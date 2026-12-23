// Import first: tests never write to the real home folder.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { SLUG } from '../brand.ts'
process.env[`${SLUG.toUpperCase().replace(/\W/g, '_')}_HOME`] = mkdtempSync(path.join(tmpdir(), 'town-home-'))
