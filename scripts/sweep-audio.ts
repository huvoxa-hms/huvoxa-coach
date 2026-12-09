import { getDb } from "../src/lib/db";
import { R2Storage } from "../src/lib/pipeline/storage";
import { sweepDueRecordings } from "../src/lib/retention/audio";

sweepDueRecordings(getDb(), R2Storage.fromEnv())
  .then((r) => { console.log(JSON.stringify(r)); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
