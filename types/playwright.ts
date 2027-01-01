// The part of Playwright that the dev scripts use. It is not a dependency: the scripts borrow a copy from another folder on the
// author's machine, so its own types are not there either.

interface Locator {
  click(o?: object): Promise<void>
  hover(): Promise<void>
  first(): Locator
  boundingBox(): Promise<{ x: number; y: number; width: number; height: number } | null>
}
export interface Page {
  goto(url: string, o?: { waitUntil?: string; timeout?: number }): Promise<unknown>
  evaluate<R, A>(f: string | ((arg: A) => R | Promise<R>), arg?: A): Promise<R>
  addInitScript<A>(f: string | ((arg: A) => void), arg?: A): Promise<void>
  waitForFunction<A>(f: string | ((arg: A) => unknown), arg?: A, o?: { timeout?: number; polling?: number | 'raf' }): Promise<unknown>
  waitForSelector(s: string, o?: { timeout?: number; state?: string }): Promise<unknown>
  waitForTimeout(ms: number): Promise<void>
  screenshot(o?: { path?: string; type?: 'png' | 'jpeg'; quality?: number; timeout?: number; clip?: { x: number; y: number; width: number; height: number } }): Promise<Buffer>
  addStyleTag(o: { content: string }): Promise<unknown>
  setViewportSize(o: { width: number; height: number }): Promise<void>
  click(s: string, o?: object): Promise<void>
  fill(s: string, v: string): Promise<void>
  hover(s: string): Promise<void>
  tap(s: string): Promise<void>
  textContent(s: string): Promise<string | null>
  innerText(s: string): Promise<string>
  isVisible(s: string): Promise<boolean>
  reload(o?: object): Promise<unknown>
  close(): Promise<void>
  on(what: 'pageerror', f: (e: Error) => void): void
  on(what: 'console', f: (m: { type(): string; text(): string }) => void): void
  on(what: string, f: (e: { url(): string }) => void): void
  once(what: 'pageerror', f: (e: Error) => void): void
  setDefaultTimeout(ms: number): void
  title(): Promise<string>
  locator(s: string, o?: { hasText?: string }): Locator
  keyboard: { down(k: string): Promise<void>; up(k: string): Promise<void>; press(k: string): Promise<void>; type(s: string): Promise<void> }
  mouse: { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(o?: { button?: string }): Promise<void>; up(o?: { button?: string }): Promise<void>; click(x: number, y: number, o?: object): Promise<void>; dblclick(x: number, y: number): Promise<void>; wheel(dx: number, dy: number): Promise<void> }
  touchscreen: { tap(x: number, y: number): Promise<void> }
  context(): Context
  video(): { path(): Promise<string> } | null
}
export interface PageOptions {
  viewport?: { width: number; height: number }
  deviceScaleFactor?: number
  isMobile?: boolean
  hasTouch?: boolean
  reducedMotion?: string
  userAgent?: string
  recordVideo?: { dir: string; size?: { width: number; height: number } }
  [other: string]: unknown
}
/** The devtools connection. Its commands answer with plain JSON. */
export interface Cdp {
  send(what: string, args?: object): Promise<Record<string, unknown>>
  on(what: string, f: (e: Record<string, unknown>) => void): void
}
export interface Context {
  newPage(): Promise<Page>
  newCDPSession(p: Page): Promise<Cdp>
  close(): Promise<void>
}
export interface Browser {
  newPage(o?: PageOptions): Promise<Page>
  newContext(o?: PageOptions): Promise<Context>
  close(): Promise<void>
  version(): string
}
interface Kind {
  launch(o?: { channel?: string; headless?: boolean; args?: string[]; executablePath?: string }): Promise<Browser>
}
export interface Playwright {
  chromium: Kind
  firefox: Kind
  webkit: Kind
}
