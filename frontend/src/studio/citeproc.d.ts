declare module 'citeproc' {
  interface CiteItem { id: string; locator?: string; label?: string; prefix?: string; suffix?: string; 'author-only'?: boolean; 'suppress-author'?: boolean }
  interface Cluster { citationID: string; citationItems: CiteItem[]; properties: { noteIndex: number } }
  interface Engine {
    setOutputFormat(format: string): void
    updateItems(ids: string[]): void
    appendCitationCluster(cluster: Cluster): [number, string][]
    makeBibliography(): [{ entry_ids: string[][] }, string[]] | false
  }
  const CSL: { Engine: new(system: { retrieveLocale(language: string): string; retrieveItem(id: string): object }, style: string, locale: string) => Engine }
  export default CSL
}
