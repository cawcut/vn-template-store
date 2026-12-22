import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const prefix = 'virtual:vn-messages/'
const scopes = ['common', 'showcase', 'admin'] as const

/** One translator-facing JSON source, separately compiled namespace modules. */
export function i18nMessages(): Plugin {
  return {
    name: 'vn-i18n-message-namespaces',
    enforce: 'pre',
    resolveId(id) {
      if (id.startsWith(prefix)) return '\0' + id
    },
    load(id) {
      if (!id.startsWith('\0' + prefix)) return
      const [locale, scope] = id.slice(prefix.length + 1).split('/')
      const catalogFile = fileURLToPath(
        new URL(`../src/i18n/messages/${locale}.json`, import.meta.url)
      )
      if (!scopes.includes(scope as (typeof scopes)[number]))
        throw new Error('Unknown message namespace')
      this.addWatchFile(catalogFile)
      const catalog = JSON.parse(readFileSync(catalogFile, 'utf8'))
      return `export default ${JSON.stringify(catalog[scope])};`
    },
    transform(code, id) {
      if (!/\.[cm]?tsx?$/.test(id) || !id.includes('/src/')) return
      const rewritten = code.replace(
        /import\s*\{\s*((?:common|showcase|admin)(?:\s+as\s+\w+)?(?:\s*,\s*(?:common|showcase|admin)(?:\s+as\s+\w+)?)*\s*,?)\s*\}\s*from\s*['"]\.\/messages\/([\w-]+)\.json['"]/g,
        (_statement, names: string, locale: string) =>
          names
            .split(',')
            .filter((name) => name.trim())
            .map((name) => {
              const [scope, alias] = name.trim().split(/\s+as\s+/)
              return `import ${alias ?? scope} from '${prefix}${locale}/${scope}';`
            })
            .join('\n')
      )
      if (rewritten !== code) return { code: rewritten, map: null }
    },
    handleHotUpdate(context) {
      const locale = context.file.match(
        /\/i18n\/messages\/([\w-]+)\.json$/
      )?.[1]
      if (!locale) return
      return scopes.flatMap((scope) => {
        const module = context.server.moduleGraph.getModuleById(
          '\0' + prefix + locale + '/' + scope
        )
        return module ? [module] : []
      })
    },
  }
}
