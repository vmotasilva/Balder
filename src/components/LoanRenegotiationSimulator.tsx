import React, { useMemo, useState } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import type { LoanContractGroup, PrepayMode } from '../utils/loanMath';
import { simulateLoanRenegotiation } from '../utils/loanMath';
import { NumberInput } from './NumberInput';
import { DecimalInput } from './DecimalInput';
import { DateInput } from './DateInput';
import { InfoButton } from './InfoButton';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const br = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—');
const localToday = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

/**
 * Simulador de antecipação + renegociação de um contrato. Só calcula: não altera nenhum lançamento.
 * Ex.: pagar as últimas parcelas hoje (com desconto) e refazer o saldo restante na mesma quantidade
 * de parcelas que ainda estava em aberto, o que reduz o valor mensal.
 */
export const LoanRenegotiationSimulator: React.FC<{ group: LoanContractGroup }> = ({ group }) => {
  const openCount = group.openInstallments.length;

  const [simulationDate, setSimulationDate] = useState(localToday);
  const [prepayCount, setPrepayCount] = useState(Math.min(2, openCount));
  const [prepayMode, setPrepayMode] = useState<PrepayMode>('LAST');
  const [renegotiate, setRenegotiate] = useState(true);
  // null = ainda não editado: acompanha a quantidade em aberto do contrato ("mesma quantidade")
  const [customCount, setCustomCount] = useState<number | null>(null);
  const [customRate, setCustomRate] = useState<number | null>(null);

  const newCount = customCount ?? openCount;
  const rate = customRate ?? group.interestRatePercent;

  const result = useMemo(
    () =>
      simulateLoanRenegotiation({
        openInstallments: group.openInstallments.map((m) => ({ dueDate: m.dueDate, amount: m.amount })),
        simulationDate,
        contractRatePercent: group.interestRatePercent,
        prepayCount,
        prepayMode,
        newInstallmentCount: renegotiate ? newCount : null,
        newRatePercent: rate,
      }),
    [group, simulationDate, prepayCount, prepayMode, renegotiate, newCount, rate]
  );

  if (openCount === 0) return null;

  const allPrepaid = result.currentCount > 0 && result.prepaid.length === result.currentCount;
  const saving = result.totalSaving;

  return (
    <div className="glass-card loan-sim-card">
      <h3 className="text-md font-bold text-white label-with-info" style={{ margin: 0 }}>
        <Sparkles size={16} className="text-cyan" />
        Simular Antecipação & Renegociação
        <InfoButton title="Antecipar e renegociar">
          <p>
            Simule pagar parcelas hoje com desconto e, se quiser, refazer o saldo restante em outra quantidade de parcelas
            (Tabela Price). Exemplo: pagar as últimas parcelas e renegociar mantendo a mesma quantidade em aberto reduz o
            valor mensal.
          </p>
          <p>É só uma simulação: nada é lançado nem alterado no contrato.</p>
        </InfoButton>
      </h3>

      <div className="loan-sim-form">
        <div className="form-group">
          <label>Data do pagamento</label>
          <DateInput className="form-input" value={simulationDate} showToday onChange={(e) => setSimulationDate(e.target.value || localToday())} />
        </div>

        <div className="form-group">
          <label>Parcelas a pagar agora (de {openCount})</label>
          <NumberInput className="form-input" min={0} max={openCount} fallback={0} value={prepayCount} onValueChange={setPrepayCount} />
        </div>

        <div className="form-group">
          <label>Quais parcelas</label>
          <div className="grid-filter-pills">
            <button type="button" className={`pill-btn ${prepayMode === 'LAST' ? 'active' : ''}`} onClick={() => setPrepayMode('LAST')}>
              Últimas
            </button>
            <button type="button" className={`pill-btn ${prepayMode === 'NEXT' ? 'active' : ''}`} onClick={() => setPrepayMode('NEXT')}>
              Próximas
            </button>
          </div>
        </div>
      </div>

      <label className="loan-sim-toggle">
        <input type="checkbox" checked={renegotiate} onChange={(e) => setRenegotiate(e.target.checked)} />
        <span>Renegociar o saldo restante em novas parcelas</span>
      </label>

      {renegotiate && !allPrepaid && (
        <div className="loan-sim-form">
          <div className="form-group">
            <label>Nova quantidade de parcelas</label>
            <NumberInput className="form-input" min={1} max={480} fallback={openCount} value={newCount} onValueChange={setCustomCount} />
            <div className="loan-sim-presets">
              <button type="button" className="pill-btn" onClick={() => setCustomCount(openCount)}>
                Manter {openCount} em aberto
              </button>
              {prepayCount > 0 && prepayCount < openCount && (
                <button type="button" className="pill-btn" onClick={() => setCustomCount(openCount - prepayCount)}>
                  Só as {openCount - prepayCount} restantes
                </button>
              )}
            </div>
          </div>
          <div className="form-group">
            <label>Taxa da renegociação (% a.m.)</label>
            <DecimalInput className="form-input" money={false} maxFractionDigits={3} value={rate} onValueChange={setCustomRate} />
            {customRate !== null && customRate !== group.interestRatePercent && (
              <button type="button" className="pill-btn" onClick={() => setCustomRate(null)}>
                Voltar à do contrato ({group.interestRatePercent.toLocaleString('pt-BR')}%)
              </button>
            )}
          </div>
        </div>
      )}

      <div className="loan-sim-compare">
        <div className="loan-sim-col">
          <span className="loan-sim-col-title">Hoje, sem mudar nada</span>
          <div><span>Parcelas em aberto</span><strong>{result.currentCount}x</strong></div>
          <div><span>Valor da parcela</span><strong>{brl(result.currentInstallmentValue)}</strong></div>
          <div><span>Total a pagar</span><strong>{brl(result.currentTotalNominal)}</strong></div>
          <div><span>Última parcela</span><strong>{br(result.currentLastDueDate)}</strong></div>
        </div>

        <ArrowRight size={18} className="loan-sim-arrow" />

        <div className="loan-sim-col loan-sim-col--after">
          <span className="loan-sim-col-title">Com a simulação</span>
          <div><span>Pago em {br(simulationDate)}</span><strong className="text-cyan">{brl(result.payTodayTotal)}</strong></div>
          <div>
            <span>{result.renegotiated ? 'Novas parcelas' : 'Parcelas restantes'}</span>
            <strong>{result.newCount}x</strong>
          </div>
          <div>
            <span>Valor da parcela</span>
            <strong>
              {result.newCount > 0 ? brl(result.newInstallmentValue) : '—'}
              {result.newCount > 0 && Math.abs(result.installmentChange) >= 0.01 && (
                <small className={result.installmentChange > 0 ? 'text-emerald' : 'text-amber'}>
                  {' '}({result.installmentChange > 0 ? '−' : '+'}{brl(Math.abs(result.installmentChange))})
                </small>
              )}
            </strong>
          </div>
          <div><span>Última parcela</span><strong>{br(result.lastDueDate)}</strong></div>
        </div>
      </div>

      <div className={`loan-sim-result ${saving >= 0 ? 'is-positive' : 'is-negative'}`}>
        <span>{saving >= 0 ? 'Economia total no contrato' : 'Custo adicional no contrato'}</span>
        <strong>{brl(Math.abs(saving))}</strong>
        <small>
          Desconto das parcelas antecipadas: {brl(result.prepaidDiscount)}
          {result.renegotiated ? ` · saldo renegociado hoje: ${brl(result.remainingDebtToday)}` : ''}
        </small>
      </div>

      {result.prepaid.length > 0 && (
        <details className="loan-sim-details">
          <summary>Ver as {result.prepaid.length} parcela(s) pagas agora</summary>
          <ul>
            {result.prepaid.map((p) => (
              <li key={p.dueDate}>
                <span>Vence {br(p.dueDate)}</span>
                <span>{brl(p.amount)} → <strong className="text-emerald">{brl(p.payToday)}</strong></span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="loan-sim-note">
        Estimativa com a regra de valor presente do contrato. O valor real da renegociação depende do que o banco oferecer
        (taxa, IOF e tarifas); ajuste a taxa acima para comparar propostas.
      </p>
    </div>
  );
};
