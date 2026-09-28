import process from 'node:process';
import path from 'node:path';
import {promisify} from 'node:util';
import {fileURLToPath, pathToFileURL} from 'node:url';
import childProcess from 'node:child_process';

const execFile = promisify(childProcess.execFile);
const {platform} = process;

export default async function revealFile(filePath) {
	if (typeof filePath !== 'string' && !(filePath instanceof URL)) {
		throw new TypeError(`Expected a string or URL, got ${typeof filePath}`);
	}

	if (filePath instanceof URL) {
		filePath = fileURLToPath(filePath);
	}

	if (!path.isAbsolute(filePath)) {
		throw new TypeError('Path must be absolute');
	}

	if (platform === 'darwin') {
		await execFile('open', ['--reveal', filePath]);
	} else if (platform === 'win32') {
		// The argument is passed verbatim, so a quote would end the path and let the rest become more arguments. Control characters are rejected too, as it is unclear how Explorer parses them. Windows paths cannot contain either anyway.
		if (/[\p{Control}"]/v.test(filePath)) {
			throw new TypeError('Path must not contain double quotes or control characters');
		}

		// Explorer expects backslashes
		const windowsPath = filePath.replaceAll('/', '\\');

		// An absolute path, because Windows looks for a bare program name in the current directory first.
		const explorerPath = path.win32.join(process.env.SystemRoot || String.raw`C:\Windows`, 'explorer.exe');

		// Explorer returns exit code 1 even when it succeeds.
		// Explorer does not use the standard argument parsing, so Node.js must not quote and escape the argument.
		try {
			await execFile(explorerPath, [`/select,"${windowsPath}"`], {windowsVerbatimArguments: true});
		} catch (error) {
			if (Number(error?.code) !== 1) {
				throw error;
			}
		}
	} else {
		// Linux: Use D-Bus FileManager1 interface
		// Convert to file:// URL as required by the D-Bus interface
		// The URL goes into a GVariant string literal. Percent-encoding the single quote (the URL already encodes backslashes) leaves nothing that can end the literal.
		const fileUrl = pathToFileURL(filePath).href.replaceAll('\'', '%27');

		await execFile('gdbus', [
			'call',
			'--session',
			'--dest',
			'org.freedesktop.FileManager1',
			'--object-path',
			'/org/freedesktop/FileManager1',
			'--method',
			'org.freedesktop.FileManager1.ShowItems',
			`['${fileUrl}']`,
			'',
		]);
	}
}
