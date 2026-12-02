-- Valor do avulso definido à mão para o mês (Financeiro → Dados do mês).
-- null = calculado: (custo do campo ÷ total de pontos) × multiplicador.
-- Rode no SQL Editor do Supabase depois de 0004.

alter table meses
  add column valor_avulso_centavos int check (valor_avulso_centavos > 0);
