import { useEffect, useState } from 'react'
import { compileHandoff } from '../core'
import type { CompileOptions, CompiledHandoff, Workspace } from '../core/types'

export interface CompiledSnapshot { generation: number; result: CompiledHandoff }
/** Invalidating the generation disables export immediately while the next snapshot is debounced. */
export function useCompiled(workspace: Workspace, options: CompileOptions, generation: number) {
  const [snapshot, setSnapshot] = useState<CompiledSnapshot>()
  useEffect(() => {
    const timer = setTimeout(() => setSnapshot({ generation, result: compileHandoff(workspace, options) }), 120)
    return () => clearTimeout(timer)
  }, [workspace, options, generation])
  return snapshot
}
