export type MemoryRow = Record<string, unknown> & { id?: string }

export type MemoryDb = {
  tables: Record<string, MemoryRow[]>
  auth: {
    getUser: () => Promise<{ data: { user: { id: string } | null } }>
  }
  from: (table: string) => MemoryQuery
}

type MemoryQuery = {
  insert: (row: MemoryRow) => MemoryQuery
  update: (patch: MemoryRow) => MemoryQuery
  delete: () => MemoryQuery
  select: () => MemoryQuery
  single: () => Promise<{ data: MemoryRow | null; error: null }>
  eq: (column: string, value: unknown) => MemoryQuery
  then: PromiseLike<unknown>['then']
}

export function createMemoryDb(userId = 'user-1'): MemoryDb {
  const tables: Record<string, MemoryRow[]> = {
    event_signups: [],
    blackout_dates: [],
  }
  let nextId = 1

  function from(table: string): MemoryQuery {
    if (!tables[table]) tables[table] = []
    const filters: [string, unknown][] = []
    let op: 'insert' | 'update' | 'delete' | null = null
    let row: MemoryRow | null = null
    let patch: MemoryRow | null = null
    let inserted: MemoryRow | null = null

    const query = {
      insert(next: MemoryRow) {
        op = 'insert'
        row = next
        return query
      },
      update(next: MemoryRow) {
        op = 'update'
        patch = next
        return query
      },
      delete() {
        op = 'delete'
        return query
      },
      select() {
        return query
      },
      single() {
        run()
        return Promise.resolve({ data: inserted, error: null })
      },
      eq(column: string, value: unknown) {
        filters.push([column, value])
        return query
      },
      then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
        return Promise.resolve(run()).then(resolve, reject)
      },
    }

    function matches(existing: MemoryRow) {
      return filters.every(([column, value]) => existing[column] === value)
    }

    function run() {
      if (op === 'insert' && row) {
        inserted = { id: `row-${nextId++}`, ...row }
        tables[table].push(inserted)
      }
      if (op === 'update' && patch) {
        for (const existing of tables[table]) {
          if (matches(existing)) Object.assign(existing, patch)
        }
      }
      if (op === 'delete') {
        tables[table] = tables[table].filter((existing) => !matches(existing))
      }
      return { data: null, error: null }
    }

    return query as MemoryQuery
  }

  return {
    tables,
    auth: {
      getUser: async () => ({ data: { user: { id: userId } } }),
    },
    from,
  }
}
