use std::{
    ffi::c_void,
    io,
    mem::{MaybeUninit, size_of},
    os::windows::{
        io::{AsRawHandle, FromRawHandle, OwnedHandle, RawHandle},
        process::CommandExt,
    },
    process::{Child, Command},
    ptr, thread,
    time::{Duration, Instant},
};

const CREATE_SUSPENDED: u32 = 0x0000_0004;
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x0000_2000;
const JOB_OBJECT_BASIC_ACCOUNTING_INFORMATION: i32 = 1;
const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: i32 = 9;
const TH32CS_SNAPTHREAD: u32 = 4;
const THREAD_SUSPEND_RESUME: u32 = 2;

#[repr(C)]
struct BasicLimits {
    process_user_time_limit: i64,
    job_user_time_limit: i64,
    limit_flags: u32,
    min_working_set_size: usize,
    max_working_set_size: usize,
    active_process_limit: u32,
    affinity: usize,
    priority_class: u32,
    scheduling_class: u32,
}

#[repr(C)]
struct ExtendedLimits {
    basic: BasicLimits,
    io_counters: [u64; 6],
    process_memory_limit: usize,
    job_memory_limit: usize,
    peak_process_memory_used: usize,
    peak_job_memory_used: usize,
}

#[repr(C)]
struct Accounting {
    total_user_time: i64,
    total_kernel_time: i64,
    this_period_user_time: i64,
    this_period_kernel_time: i64,
    total_page_fault_count: u32,
    total_processes: u32,
    active_processes: u32,
    total_terminated_processes: u32,
}

#[repr(C)]
struct ThreadEntry {
    size: u32,
    usage: u32,
    id: u32,
    owner_process_id: u32,
    base_priority: i32,
    delta_priority: i32,
    flags: u32,
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> RawHandle;
    fn SetInformationJobObject(job: RawHandle, class: i32, info: *const c_void, len: u32) -> i32;
    fn QueryInformationJobObject(
        job: RawHandle,
        class: i32,
        info: *mut c_void,
        len: u32,
        written: *mut u32,
    ) -> i32;
    fn AssignProcessToJobObject(job: RawHandle, process: RawHandle) -> i32;
    fn TerminateJobObject(job: RawHandle, exit_code: u32) -> i32;
    fn CreateToolhelp32Snapshot(flags: u32, pid: u32) -> RawHandle;
    fn Thread32First(snapshot: RawHandle, entry: *mut ThreadEntry) -> i32;
    fn Thread32Next(snapshot: RawHandle, entry: *mut ThreadEntry) -> i32;
    fn OpenThread(access: u32, inherit: i32, id: u32) -> RawHandle;
    fn ResumeThread(thread: RawHandle) -> u32;
}

pub(super) struct ProcessTree(OwnedHandle);

impl ProcessTree {
    pub(super) fn spawn(command: &mut Command) -> io::Result<(Child, Self)> {
        // SAFETY: Null arguments create an anonymous, non-inheritable, owned job.
        let job = Self(owned_handle(unsafe {
            CreateJobObjectW(ptr::null(), ptr::null())
        })?);
        // SAFETY: The C layout contains integers only, with zero the default for unused limits.
        let mut limits: ExtendedLimits = unsafe { std::mem::zeroed() };
        limits.basic.limit_flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        // SAFETY: The owned handle and the class-specific input buffer are live for the call.
        checked(unsafe {
            SetInformationJobObject(
                job.0.as_raw_handle(),
                JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,
                ptr::from_ref(&limits).cast(),
                size_of::<ExtendedLimits>() as u32,
            )
        })?;

        // A live process could spawn descendants between CreateProcess and AssignProcessToJobObject.
        let mut child = command
            .creation_flags(CREATE_SUSPENDED | CREATE_NO_WINDOW)
            .spawn()?;
        // SAFETY: The job and suspended child handles are live for the call.
        let assigned = checked(unsafe {
            AssignProcessToJobObject(job.0.as_raw_handle(), child.as_raw_handle())
        });
        if let Err(error) = assigned.and_then(|()| resume_initial_thread(child.id())) {
            if let Err(cleanup_error) = child.kill().and_then(|()| child.wait().map(|_| ())) {
                tracing::error!(%cleanup_error, "Could not reap suspended Chromium");
            }
            return Err(error);
        }
        Ok((child, job))
    }

    pub(super) fn terminate(&self, child: &mut Child) -> io::Result<()> {
        // SAFETY: The process job is exclusively owned by this guard.
        checked(unsafe { TerminateJobObject(self.0.as_raw_handle(), 1) })?;
        child.wait()?;
        let deadline = Instant::now() + Duration::from_secs(3);
        loop {
            let mut accounting = MaybeUninit::<Accounting>::uninit();
            // SAFETY: The output buffer is sized for BasicAccountingInformation.
            checked(unsafe {
                QueryInformationJobObject(
                    self.0.as_raw_handle(),
                    JOB_OBJECT_BASIC_ACCOUNTING_INFORMATION,
                    accounting.as_mut_ptr().cast(),
                    size_of::<Accounting>() as u32,
                    ptr::null_mut(),
                )
            })?;
            // SAFETY: A successful query initialized the complete accounting structure.
            if unsafe { accounting.assume_init() }.active_processes == 0 {
                return Ok(());
            }
            if Instant::now() >= deadline {
                return Err(io::Error::new(
                    io::ErrorKind::TimedOut,
                    "Chromium Job Object still contains active processes",
                ));
            }
            thread::sleep(Duration::from_millis(10));
        }
    }
}

fn resume_initial_thread(pid: u32) -> io::Result<()> {
    // SAFETY: This returns a new owned snapshot handle.
    let snapshot = owned_handle(unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD, 0) })?;
    let mut entry = ThreadEntry {
        size: size_of::<ThreadEntry>() as u32,
        usage: 0,
        id: 0,
        owner_process_id: 0,
        base_priority: 0,
        delta_priority: 0,
        flags: 0,
    };
    // SAFETY: The snapshot and C-layout out buffer are live and correctly sized.
    let mut found = unsafe { Thread32First(snapshot.as_raw_handle(), &mut entry) };
    while found != 0 {
        if entry.owner_process_id == pid {
            // SAFETY: This opens a new handle to the suspended initial thread in the job.
            let thread = owned_handle(unsafe { OpenThread(THREAD_SUSPEND_RESUME, 0, entry.id) })?;
            // SAFETY: The thread handle was opened with THREAD_SUSPEND_RESUME.
            let previous = unsafe { ResumeThread(thread.as_raw_handle()) };
            return match previous {
                1 => Ok(()),
                u32::MAX => Err(io::Error::last_os_error()),
                _ => Err(io::Error::other(
                    "Unexpected Chromium initial thread suspend count",
                )),
            };
        }
        entry.size = size_of::<ThreadEntry>() as u32;
        // SAFETY: The snapshot and C-layout out buffer are live and correctly sized.
        found = unsafe { Thread32Next(snapshot.as_raw_handle(), &mut entry) };
    }
    Err(io::Error::other(
        "Could not find the suspended Chromium initial thread",
    ))
}

fn checked(result: i32) -> io::Result<()> {
    if result == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

fn owned_handle(raw: RawHandle) -> io::Result<OwnedHandle> {
    if raw.is_null() || raw as isize == -1 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: The successful Win32 constructor gave ownership to the caller.
    Ok(unsafe { OwnedHandle::from_raw_handle(raw) })
}
