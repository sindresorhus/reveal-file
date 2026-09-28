// `revealFile()` hands its target to the system file manager, so a test must never reach the real
// one. This module replaces `child_process.execFile`, which is the only way out of `index.js`.
// It is loaded through a `--import` preload because `index.js` promisifies `execFile` while it
// evaluates, so the swap has to happen before that module is in the graph.
//
// There is deliberately no pass-through to the original function, so no test run can open Finder,
// whatever the code under test does.
import fs from 'node:fs';
import process from 'node:process';
import childProcess from 'node:child_process';

// The calls the code under test tried to make, in order.
export const calls = [];

function stubExecFile(file, arguments_, options, callback) {
	const invokeCallback = typeof options === 'function' ? options : callback;

	const call = {file, arguments: arguments_, options: typeof options === 'function' ? undefined : options};
	calls.push(call);

	// A child process started with the preload also inherits it, so the calls are written out for
	// whichever test process owns them.
	const logPath = process.env.REVEAL_FILE_STUB_LOG;

	if (logPath !== undefined) {
		fs.appendFileSync(logPath, `${JSON.stringify(call)}\n`);
	}

	queueMicrotask(() => {
		invokeCallback(undefined, {stdout: '', stderr: ''});
	});
}

childProcess.execFile = stubExecFile;

// Lets a test prove the replacement took effect before it trusts a recorded call.
export const isStubbed = childProcess.execFile === stubExecFile;
