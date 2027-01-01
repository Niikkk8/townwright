import { spawn } from 'node:child_process'
export const opener = (url: string, on: NodeJS.Platform = process.platform): [command: string, args: string[]] => (on === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [on === 'darwin' ? 'open' : 'xdg-open', [url]])
// A machine without a desktop (SSH, a container, some WSL setups) has nothing to open it with: say so once.
export function openPage(url: string, failed: () => void, on: NodeJS.Platform = process.platform) {
  let told = false; const no = () => { if (!told) { told = true; failed() } }, [c, args] = opener(url, on)
  spawn(c, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', no).on('exit', (code) => { if (code) no() }).unref()
}
