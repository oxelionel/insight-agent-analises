import { useRef, useState } from 'react';
import { LuImage, LuScanText, LuTrash2 } from 'react-icons/lu';
import { Badge, Button, IconButton, Modal } from './ui/primitives';
import { Field, Input, Select, Textarea } from './ui/fields';
import { useApp } from '../store/AppContext';
import { useToast } from '../store/ToastContext';
import { SOURCES } from '../data/catalog';
import type { Problem, SourceKey } from '../types';
import { todayISO } from '../utils/format';

interface OcrItem {
  id: number;
  fileName: string;
  url: string;
  status: 'lendo' | 'pronto' | 'erro';
  progress: number; // 0-100
  text: string;
  source: SourceKey;
  author: string;
  date: string;
  error?: string;
}

let seq = 1;

/** Limpa o texto lido da imagem: junta linhas quebradas e tira espaços repetidos. */
function cleanOcrText(raw: string): string {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function OcrImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { importManifestations } = useApp();
  const notify = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<OcrItem[]>([]);
  const [result, setResult] = useState<{ added: number; problems: Problem[]; newProblems: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const patch = (id: number, p: Partial<OcrItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const readImages = async (files: File[]) => {
    if (files.length === 0) return;
    setResult(null);
    const fresh: OcrItem[] = files.map((f) => ({
      id: seq++,
      fileName: f.name,
      url: URL.createObjectURL(f),
      status: 'lendo',
      progress: 0,
      text: '',
      source: 'instagram',
      author: 'Cliente (print)',
      date: todayISO(),
    }));
    setItems((list) => [...list, ...fresh]);
    setBusy(true);
    try {
      // Carrega o leitor de texto só quando precisa (é pesado). A imagem nunca
      // sai do navegador. Se os arquivos do leitor estiverem junto do sistema
      // (public/tesseract, uso local), usa eles; na versão publicada, onde esses
      // arquivos binários não acompanham o código, baixa só o leitor (nunca a
      // imagem) de um CDN público, com versões fixadas iguais às do projeto.
      const Tesseract = (await import('tesseract.js')).default as any;
      let currentId = fresh[0].id;
      const base = window.location.pathname.replace(/[^/]*$/, '');
      const localWorker = `${base}tesseract/worker.min.js`;
      let hasLocalReader = false;
      try {
        const probe = await fetch(localWorker, { method: 'HEAD' });
        hasLocalReader = probe.ok && /javascript|ecmascript/.test(probe.headers.get('content-type') ?? '');
      } catch {
        hasLocalReader = false;
      }
      const readerPaths = hasLocalReader
        ? { workerPath: localWorker, corePath: `${base}tesseract/core`, langPath: `${base}tesseract/lang` }
        : {
            workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js',
            corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',
            langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/por/4.0.0_best_int',
          };
      const worker = await Tesseract.createWorker('por', undefined, {
        ...readerPaths,
        gzip: true,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') patch(currentId, { progress: Math.round(m.progress * 100) });
        },
      });
      try {
        for (let i = 0; i < files.length; i++) {
          currentId = fresh[i].id;
          try {
            const { data } = await worker.recognize(files[i]);
            const text = cleanOcrText(data.text ?? '');
            patch(currentId, {
              status: 'pronto',
              progress: 100,
              text,
              error: text.length < 8 ? 'Li pouco texto nessa imagem. Confira o print ou digite o texto aqui embaixo.' : undefined,
            });
          } catch {
            patch(currentId, { status: 'erro', error: 'Não consegui ler essa imagem. Tente um print mais nítido ou digite o texto.' });
          }
        }
      } finally {
        await worker.terminate();
      }
    } catch {
      fresh.forEach((f) => patch(f.id, { status: 'erro', error: 'O leitor de texto não carregou. Tente de novo; se continuar, digite o texto da reclamação.' }));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const valid = items.filter((i) => i.status === 'pronto' && i.text.trim().length >= 8);

  const confirm = () => {
    if (valid.length === 0) return;
    const r = importManifestations(
      valid.map((i) => ({ content: i.text.trim(), date: i.date, source: i.source, author: i.author.trim() || 'Cliente (print)' })),
      'print/foto',
    );
    setResult(r);
    setItems([]);
    notify('success', `${r.added} manifestação(ões) do print entraram`, 'Já classificadas e agrupadas nos problemas.');
  };

  const close = () => {
    items.forEach((i) => URL.revokeObjectURL(i.url));
    setItems([]);
    setResult(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Adicionar por print ou foto"
      subtitle="Tire um print da reclamação/comentário e eu leio o texto da imagem aqui no navegador"
      footer={
        result ? (
          <Button onClick={close}>Fechar</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>Cancelar</Button>
            <Button onClick={confirm} disabled={busy || valid.length === 0}>
              Salvar {valid.length > 0 ? valid.length : ''} e agrupar
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4">
          <p className="text-sm font-semibold text-emerald-700">
            {result.added} manifestação(ões) do print entraram, foram classificadas e agrupadas.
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
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center transition hover:border-blue-400 hover:bg-blue-50/50"
          >
            <LuScanText className="h-8 w-8 text-blue-600" />
            <span className="text-sm font-semibold text-slate-800">Clique para enviar um ou vários prints/fotos</span>
            <span className="max-w-md text-xs text-slate-500">
              Vale print do Instagram, Google, Reclame Aqui, TikTok, WhatsApp... A leitura acontece aqui no seu navegador: a imagem não é enviada para nenhum servidor. Na primeira vez pode demorar um pouco para carregar o leitor.
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            aria-label="Imagens dos prints"
            onChange={(e) => readImages(Array.from(e.target.files ?? []))}
          />

          {items.length > 0 && (
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
              <b>Confira o texto lido antes de salvar</b> — a leitura de imagem pode trocar letras. Corrija o que estiver errado, escolha de onde veio o print e só então salve. Nada entra sem você revisar.
            </p>
          )}

          {items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-slate-200 p-3.5">
              <div className="flex items-start gap-3">
                <img src={item.url} alt={`Print ${item.fileName}`} className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-slate-700">
                    <LuImage className="h-3.5 w-3.5 shrink-0" /> {item.fileName}
                  </p>
                  {item.status === 'lendo' && (
                    <div className="mt-2">
                      <p className="text-xs text-slate-500">Lendo o texto da imagem… {item.progress}%</p>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={item.progress} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${Math.max(item.progress, 4)}%` }} />
                      </div>
                    </div>
                  )}
                  {item.error && <p className="mt-1.5 text-xs text-amber-700">{item.error}</p>}
                </div>
                <IconButton icon={LuTrash2} label="Remover imagem" tone="danger" onClick={() => setItems((list) => list.filter((i) => i.id !== item.id))} />
              </div>
              {item.status !== 'lendo' && (
                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <Field label="Texto lido (confira e corrija)" className="md:col-span-3">
                    <Textarea value={item.text} onChange={(e) => patch(item.id, { text: e.target.value })} placeholder="Texto da reclamação/comentário…" />
                  </Field>
                  <Field label="De onde veio esse print?">
                    <Select value={item.source} onChange={(e) => patch(item.id, { source: e.target.value as SourceKey })}>
                      {Object.entries(SOURCES).map(([k, s]) => (
                        <option key={k} value={k}>{s.label}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Autor (opcional)">
                    <Input value={item.author} onChange={(e) => patch(item.id, { author: e.target.value })} />
                  </Field>
                  <Field label="Data">
                    <Input type="date" value={item.date} onChange={(e) => patch(item.id, { date: e.target.value })} />
                  </Field>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
