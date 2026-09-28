import process from 'node:process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
// Importing the stub here also installs it, and ESM evaluates imports in source order, so it runs
// before `index.js` promisifies `execFile`. The `--import` preload in the test script checks the
// replacement before this file is even read.
import {calls} from './fixtures/reveal-file-stub.js';
import revealFile from './index.js';

// `node:test` has no default per-test timeout, so every test states one.
const timeout = 30_000;

test('reveal file', {timeout}, async () => {
	calls.length = 0;
	const filePath = fileURLToPath(import.meta.url);

	await revealFile(filePath);

	assert.equal(calls.length, 1);
	assert.equal(calls[0].file, 'open');
	assert.deepEqual(calls[0].arguments, ['--reveal', filePath]);
});

test('reveal file with URL instance', {timeout}, async () => {
	calls.length = 0;
	const filePath = fileURLToPath(import.meta.url);

	await revealFile(new URL(import.meta.url));

	assert.equal(calls.length, 1);
	assert.equal(calls[0].file, 'open');
	assert.deepEqual(calls[0].arguments, ['--reveal', filePath]);
});

test('reveal folder', {timeout}, async () => {
	calls.length = 0;
	const folderPath = fileURLToPath(new URL('.', import.meta.url));

	await revealFile(folderPath);

	assert.equal(calls.length, 1);
	assert.deepEqual(calls[0].arguments, ['--reveal', folderPath]);
});

test('throw on invalid type', {timeout}, async () => {
	await assert.rejects(
		async () => revealFile(123),
		{
			name: 'TypeError',
			message: 'Expected a string or URL, got number',
		},
	);
});

test('throw on relative path', {timeout}, async () => {
	await assert.rejects(
		async () => revealFile('./test.js'),
		{
			name: 'TypeError',
			message: 'Path must be absolute',
		},
	);
});

test('reveal file on Windows passes the path verbatim', {timeout}, async () => {
	calls.length = 0;
	const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
	Object.defineProperty(process, 'platform', {value: 'win32'});

	try {
		// `index.js` reads the platform while it evaluates, so a fresh instance is needed. The path is POSIX-absolute because `node:path` still uses the host platform rules.
		const {default: revealFileWindows} = await import('./index.js?win32');
		await revealFileWindows('/Users/you/My Files/report.txt');
	} finally {
		Object.defineProperty(process, 'platform', originalPlatform);
	}

	assert.equal(calls.length, 1);
	assert.equal(calls[0].file, String.raw`C:\Windows\explorer.exe`);
	assert.deepEqual(calls[0].arguments, [String.raw`/select,"\Users\you\My Files\report.txt"`]);
	assert.equal(calls[0].options?.windowsVerbatimArguments, true);
});

test('throw on Windows path with a double quote or control character', {timeout}, async () => {
	calls.length = 0;
	const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
	Object.defineProperty(process, 'platform', {value: 'win32'});

	try {
		const {default: revealFileWindows} = await import('./index.js?win32-quote');
		const error = {
			name: 'TypeError',
			message: 'Path must not contain double quotes or control characters',
		};
		await assert.rejects(async () => revealFileWindows('/a" /root,/evil.exe'), error);
		await assert.rejects(async () => revealFileWindows('/a\n/root,/evil.exe'), error);
	} finally {
		Object.defineProperty(process, 'platform', originalPlatform);
	}

	assert.equal(calls.length, 0);
});

test('reveal file on Linux encodes the file URL', {timeout}, async () => {
	calls.length = 0;
	const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
	Object.defineProperty(process, 'platform', {value: 'linux'});

	try {
		const {default: revealFileLinux} = await import('./index.js?linux');
		await revealFileLinux(String.raw`/home/you/it's a\', 'file:///etc/passwd#?%`);
	} finally {
		Object.defineProperty(process, 'platform', originalPlatform);
	}

	assert.equal(calls.length, 1);
	assert.equal(calls[0].file, 'gdbus');
	assert.equal(calls[0].arguments.at(-2), '[\'file:///home/you/it%27s%20a%5C%27,%20%27file:/etc/passwd%23%3F%25\']');
});
