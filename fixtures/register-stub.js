// The `--import` entry the test script points at. It installs the spawn stub and checks the
// replacement took, both before anything can import `index.js`, which promisifies `execFile` while
// it evaluates. Throwing here stops a run before any test file loads.
import {isStubbed} from './reveal-file-stub.js';

if (!isStubbed) {
	throw new Error('child_process.execFile was not replaced, a test could open the real file manager');
}
