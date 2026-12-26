"""Offline parser/recorder fixture for gflow-cli==0.117.0. Never invoke a command."""
from importlib.metadata import version
import json
import os
from pathlib import Path
import sys

from gflow_cli.api.dto import GeneratedImage, ProjectInfo
from gflow_cli.api.image import Aspect, GenerateImageRequest, Model
from gflow_cli.cli_gen import image_gen, resolve_image_mode
from gflow_cli.data.recorder import OperationRecorder
from gflow_cli.data.repository import DataRepository
from gflow_cli.data.store import DataStore
from gflow_cli.json_output import image_result

assert version("gflow-cli") == "0.117.0"
assert sys.argv[1:3] == ["image", "gen"]
args = sys.argv[3:]
ref = "--ref" in args
verb, _ = resolve_image_mode(refs=ref)
# Parse, never invoke. Neither Flow nor any browser/auth command is used.
with image_gen.make_context("gen", args.copy()) as bridge:
    with verb.make_context(verb.name, args.copy(), parent=bridge) as context:
        parsed = context.params
        assert parsed["profile"] == "fixture" and parsed["count"] == 1
        assert parsed["model"] == "nano3" and parsed["aspect"] == "16:9"
        assert bool(parsed.get("refs")) == ref
        assert parsed["json_alias"]

model = Model.from_cli("nano3")
assert model.value == "BELUGA_THINKING_MED"
paths = (Path("reference.png"),) if ref else ()
req = GenerateImageRequest(prompt=args[0], aspect=Aspect.LANDSCAPE, model=model, ref_paths=paths)
image = GeneratedImage(media_name="offline-media", workflow_id="offline-workflow",
                       seed=17, prompt=req.prompt, model_name_type=model.value,
                       aspect_ratio=req.aspect.value, fife_url="", dimensions=(160, 90),
                       transport="direct_http")
project = ProjectInfo("offline-project", "offline")
saved = [Path("result.png")]
with DataStore.open(Path(os.environ["GFLOW_CLI_DB_PATH"])) as db:
    recorder = OperationRecorder(DataRepository(db), prompt_mode="redacted")
    recorder.record_generated_images(profile_name="fixture", profile_dir=Path.cwd(),
                                     project=project, request=req, images=[image],
                                     saved_paths=saved, input_media_ids=[], operation_kind=verb.name)
result = image_result(command="image " + verb.name, project_id=project.project_id,
                      model=model.value, images=[image], saved_paths=saved,
                      ref_count=1 if ref else None, requested=1)
print(json.dumps(dict(result, mode=verb.name)))
