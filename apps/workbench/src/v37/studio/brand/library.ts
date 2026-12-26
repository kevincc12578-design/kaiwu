import {
  brandHeads, resolveBrand, saveBrand, type BrandContext, type BrandInput
} from '@kaiwu/brand-kit';

export type { BrandContext, BrandInput, BrandVersion } from '@kaiwu/brand-kit';

// Each write reads the current head inside the same IndexedDB transaction.
// No original artwork, fonts or credentials are copied into the draft store.
function transaction<T>(workspace: string, c: BrandContext, mode: IDBTransactionMode,
  run: (raw: unknown, put: (value:string)=>void) => T): Promise<T> {
  return new Promise((resolve,reject) => {
    if (!workspace.trim()) throw Error('DENIED');
    const open = indexedDB.open('kaiwu-brand-drafts-v1',1);
    open.onupgradeneeded = () => open.result.createObjectStore('libraries');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('libraries',mode);
        const store = tx.objectStore('libraries');
        const key = [workspace,c.projectId];
        const get = store.get(key);
        let result: T;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error ?? Error('STORAGE_ERROR'));
        get.onsuccess = () => {
          try {
            result = run(get.result, value => store.put(value,key));
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export function listBrands(workspace: string, c: BrandContext) {
  return transaction(workspace,c,'readonly',raw => brandHeads(c,raw));
}

export function saveDraft(workspace: string, c: BrandContext, input: BrandInput, expectedVersion: number) {
  return transaction(workspace,c,'readwrite',(raw,put) => put(saveBrand(c,raw,input,expectedVersion)));
}

export function loadBrand(workspace: string, c: BrandContext, id: string, version: number) {
  return transaction(workspace,c,'readonly',raw => resolveBrand(c,raw,id,version));
}
