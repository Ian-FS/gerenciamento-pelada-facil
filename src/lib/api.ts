import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useToast } from '../components/ui/toast'
import { TEMPLATE_LISTA_PADRAO } from './lista'
import type {
  AjustePrioridade, Configuracoes, Jogador, Mes, PagamentoAvulso, PagamentoRateio, Participacao, Sabado,
} from './types'

/** Lê a tabela inteira, paginando (o Supabase devolve no máximo 1000 linhas por vez). */
async function todos<T>(tabela: string, ordem?: string): Promise<T[]> {
  const out: T[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabase.from(tabela).select('*').range(de, de + 999)
    if (ordem) q = q.order(ordem)
    const { data, error } = await q
    if (error) throw error
    out.push(...(data as T[]))
    if (data.length < 1000) return out
  }
}

export interface Base {
  config: Configuracoes
  jogadores: Jogador[]
  meses: Mes[]
  sabados: Sabado[]
  participacoes: Participacao[]
  ajustes: AjustePrioridade[]
}

const numerico = <T extends { avulso_multiplicador: number }>(x: T): T => ({
  ...x,
  avulso_multiplicador: Number(x.avulso_multiplicador),
})

/** Todos os dados públicos. O volume é pequeno, então carregamos tudo de uma vez. */
export function useBase() {
  return useQuery({
    queryKey: ['base'],
    queryFn: async (): Promise<Base> => {
      const [config, jogadores, meses, sabados, participacoes, ajustes] = await Promise.all([
        todos<Configuracoes>('configuracoes'),
        todos<Jogador>('jogadores', 'nome'),
        todos<Mes>('meses'),
        todos<Sabado>('sabados', 'data'),
        todos<Participacao>('participacoes'),
        todos<AjustePrioridade>('ajustes_prioridade'),
      ])
      return {
        // Sábado até a migração 0003 (dias_semana_padrao) ser aplicada; template padrão enquanto não for editado.
        config: {
          ...numerico(config[0]),
          dias_semana_padrao: config[0].dias_semana_padrao ?? [6],
          template_lista: config[0].template_lista ?? TEMPLATE_LISTA_PADRAO,
        },
        jogadores,
        // null até a migração 0005 (valor_avulso_centavos) ser aplicada
        meses: meses.map((m) => ({ ...numerico(m), valor_avulso_centavos: m.valor_avulso_centavos ?? null })).sort((a, b) => a.ano - b.ano || a.mes - b.mes),
        sabados,
        participacoes: participacoes.sort((a, b) => a.ordem - b.ordem),
        ajustes,
      }
    },
  })
}

/** Pagamentos (só o admin consegue ler). */
export function usePagamentos(habilitado: boolean) {
  return useQuery({
    queryKey: ['pagamentos'],
    enabled: habilitado,
    queryFn: async () => {
      const [rateio, avulso] = await Promise.all([
        todos<PagamentoRateio>('pagamentos_rateio'),
        todos<PagamentoAvulso>('pagamentos_avulso'),
      ])
      return { rateio, avulso }
    },
  })
}

/** Executa uma ou mais operações no Supabase, recarrega os dados e avisa o resultado. */
export function useSalvar() {
  const qc = useQueryClient()
  const toast = useToast()
  return async (...ops: PromiseLike<{ error: unknown }>[]) => {
    for (const op of ops) {
      const { error } = await op
      if (error) {
        toast.erro('Erro ao salvar: ' + ((error as { message?: string }).message ?? String(error)))
        throw error
      }
    }
    await qc.invalidateQueries()
    if (ops.length) toast.sucesso('Alterações salvas')
  }
}
