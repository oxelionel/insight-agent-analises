import { useRef, useState } from 'react';
import { LuDownload, LuFileSpreadsheet, LuUpload } from 'react-icons/lu';
import { Badge, Button, Modal } from './ui/primitives';
import { useApp } from '../store/AppContext';
import { useToast } from '../store/ToastContext';
import { downloadTemplate, previewSpreadsheet, type ImportPreview } from '../services/importService';
import { SOURCES } from '../data/catalog';
import type { Problem } from '../types';

type Phase = 'choose' | 'preview' | 'done';

export function ImportSpreadsheetModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, importManifestations } = useApp();
  const notify = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('choose');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<{ added: number; problems: Problem[]; newProblems: string[] } | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  const reset = () => {
    setPhase('choose');
    setPreview(null);
    setResult(null);
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const close = () => {
    reset();
    onClose();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setReading(true);
    try {
      const p = await previewSpreadsheet(file, data.manifestations);
      setPreview(p);
      setPhase('preview');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não consegui ler essa planilha. Confira se o arquivo é CSV ou XLSX.');
    } finally {
      setReading(false);
    }
  };

  const confirm = () => {
    if (!preview || preview.ready.length === 0) return;
    const r = importManifestations(preview.ready, `planilha ${preview.fileName}`);
    setResult(r);
    setPhase('done');
    notify('success', `${r.added} manifestação(ões) importadas`, 'Já classificadas e agrupadas nos problemas.');
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Importar reclamações de uma planilha"
      subtitle="CSV ou XLSX — o arquivo é lido aqui no navegador, nada é enviado para fora"
      footer={
        phase === 'preview' ? (
          <>
            <Button variant="secondary" onClick={reset}>Escolher outra planilha</Button>
            <Button onClick={confirm} disabled={!preview || preview.ready.length === 0}>
              Importar {preview?.ready.length ?? 0} e agrupar
            </Button>
          </>
        ) : phase === 'done' ? (
          <Button onClick={close}>Fechar</Button>
        ) : (
          <Button variant="secondary" onClick={close}>Cancelar</Button>
        )
      }
    >
      {phase === 'choose' && (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-600">
            Suba uma planilha com as reclamações e comentários que a empresa já tem (exportados do Google, do Excel, do sistema de atendimento...).
            Eu reconheço as colunas <b>texto</b>, <b>data</b>, <b>fonte</b>, <b>autor</b>, <b>nota</b> e <b>empresa</b> — pode vir só a coluna de texto que já funciona.
            Antes de importar, você confere uma prévia.
          </p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center transition hover:border-blue-400 hover:bg-blue-50/50"
          >
            <LuFileSpreadsheet className="h-8 w-8 text-blue-600" />
            <span className="text-sm font-semibold text-slate-800">{reading ? 'Lendo a planilha…' : 'Clique para escolher a planilha (CSV ou XLSX)'}</span>
            <span className="text-xs text-slate-500">Também há um arquivo de exemplo pronto: “exemplo-reclamacoes.csv”, junto do projeto.</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            aria-label="Arquivo da planilha"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon={LuDownload} onClick={downloadTemplate}>Baixar modelo de planilha</Button>
            <span className="text-xs text-slate-500">Modelo vazio, com as colunas certas e 3 linhas de exemplo.</span>
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>
      )}

      {phase === 'preview' && preview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'Linhas na planilha', value: preview.totalRows, tone: 'slate' as const },
              { label: 'Prontas para importar', value: preview.ready.length, tone: 'green' as const },
              { label: 'Duplicadas (puladas)', value: preview.duplicates.length, tone: 'amber' as const },
              { label: 'Ignoradas', value: preview.ignored.length, tone: 'red' as const },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center">
                <p className="text-xl font-bold text-slate-900">{s.value}</p>
                <p className="text-[11px] font-medium text-slate-500">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Arquivo: <b>{preview.fileName}</b> · colunas reconhecidas: {preview.columnsFound.join(', ')}.
          </p>
          {preview.warnings.map((w) => (
            <p key={w} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{w}</p>
          ))}

          {preview.ready.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">Amostra do que vai entrar (primeiras {Math.min(5, preview.ready.length)}):</p>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {preview.ready.slice(0, 5).map((r, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 text-slate-700">{r.content}</span>
                    <Badge>{SOURCES[r.source].label}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.duplicates.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">Duplicadas — não entram de novo:</p>
              <ul className="space-y-1 text-xs text-slate-500">
                {preview.duplicates.slice(0, 5).map((d) => (
                  <li key={d.row}>Linha {d.row}: “{d.content.slice(0, 70)}” — {d.reason}.</li>
                ))}
                {preview.duplicates.length > 5 && <li>…e mais {preview.duplicates.length - 5}.</li>}
              </ul>
            </div>
          )}

          {preview.ignored.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">Ignoradas:</p>
              <ul className="space-y-1 text-xs text-slate-500">
                {preview.ignored.slice(0, 5).map((d) => (
                  <li key={d.row}>Linha {d.row}: {d.reason}.</li>
                ))}
                {preview.ignored.length > 5 && <li>…e mais {preview.ignored.length - 5}.</li>}
              </ul>
            </div>
          )}

          {preview.ready.length === 0 && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              Nenhuma linha nova para importar. Confira se a planilha tem a coluna de texto e se as reclamações já não estão no painel.
            </p>
          )}
        </div>
      )}

      {phase === 'done' && result && (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <LuUpload className="h-4 w-4" /> {result.added} manifestação(ões) importadas, classificadas e agrupadas.
          </p>
          {result.newProblems.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Problema(s) novo(s) identificado(s): <b>{result.newProblems.join('; ')}</b>.
            </p>
          )}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-700">Problemas agrupados agora (reclamações parecidas juntas):</p>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {result.problems.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 text-slate-700">{p.name}</span>
                  <Badge tone={p.severity === 'critica' || p.severity === 'alta' ? 'red' : p.severity === 'media' ? 'amber' : 'slate'}>
                    {p.count} manifestações · gravidade {p.severity}
                  </Badge>
                </li>
              ))}
              {result.problems.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Nenhum problema recorrente por enquanto.</li>}
            </ul>
            <p className="mt-2 text-xs text-slate-500">Veja os detalhes e a sugestão de melhoria na tela “Análise inteligente” e em “Oportunidades”.</p>
          </div>
        </div>
      )}
    </Modal>
  );
}
