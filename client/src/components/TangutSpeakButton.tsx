import { useEffect, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { tangutSynth, type TangutSynthState } from '../utils/tangutSynth';

export function useTangutSynthState(): TangutSynthState {
  const [state, setState] = useState<TangutSynthState>(() => tangutSynth.getState());
  useEffect(() => tangutSynth.subscribe(setState), []);
  return state;
}

interface TangutSpeakButtonProps {
  text: string;
  reading?: string;
  compact?: boolean;
  label?: string;
  className?: string;
}

export function TangutSpeakButton({
  text,
  reading,
  compact = false,
  label = '朗讀',
  className = '',
}: TangutSpeakButtonProps) {
  const synthState = useTangutSynthState();
  const cleanText = String(text || '').trim();
  if (!cleanText) return null;

  const myKey = tangutSynth.makeKey(cleanText, reading);
  const isMine = synthState.activeKey === myKey;
  const isLoading = isMine && synthState.status === 'loading';
  const isPlaying = isMine && synthState.status === 'playing';

  return (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        void tangutSynth.speak(cleanText, reading);
      }}
      title={
        isPlaying
          ? `正在播放 ${synthState.ipa}（點擊停止）`
          : '西夏語擬音物理聲道朗讀（GX202411 / GHC · Chimera WASM · 0 Token）'
      }
      className={`inline-flex items-center gap-1 rounded-lg font-medium cursor-pointer transition shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11.5px]'
      } ${className}`}
      style={
        isPlaying
          ? {
              backgroundColor: 'rgba(52, 211, 153, 0.18)',
              border: '1px solid rgba(52, 211, 153, 0.45)',
              color: '#6ee7b7',
            }
          : {
              backgroundColor: 'rgba(231, 201, 138, 0.10)',
              border: '1px solid rgba(231, 201, 138, 0.24)',
              color: 'var(--accent)',
            }
      }
    >
      {isLoading ? (
        <Loader2 className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} animate-spin`} />
      ) : isPlaying ? (
        <Square className={`${compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} fill-current`} />
      ) : (
        <Volume2 className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      )}
      {label !== '' && <span>{isPlaying ? '停止' : isLoading ? '合成中' : label}</span>}
    </button>
  );
}

export function TangutVoiceControls() {
  const st = useTangutSynthState();
  const { system, voice, rate } = st.prefs;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t text-[11.5px]"
      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
          <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>西夏語物理聲道朗讀（Chimera WASM · 龔勳 2025「首平最高」調型 · 0 Token）</span>
        </span>
        {(st.status === 'playing' || st.status === 'loading') && (
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-[11px]"
            style={{
              backgroundColor: 'rgba(52, 211, 153, 0.12)',
              border: '1px solid rgba(52, 211, 153, 0.28)',
              color: '#6ee7b7',
            }}
          >
            <span>{st.status === 'loading' ? '合成中…' : st.ipa}</span>
            <button
              type="button"
              onClick={() => tangutSynth.stop()}
              className="underline cursor-pointer opacity-80 hover:opacity-100"
            >
              停止
            </button>
          </span>
        )}
        {st.status === 'error' && st.error && (
          <span className="text-[11px]" style={{ color: '#fca5a5' }}>
            {st.error}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <div
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg"
          style={{ backgroundColor: 'rgba(0,0,0,0.22)', border: '1px solid var(--border-hairline)' }}
        >
          {(
            [
              { id: 'gx202411' as const, label: 'GX202411' },
              { id: 'ghc' as const, label: 'GHC' },
            ]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => tangutSynth.setPrefs({ system: item.id })}
              className="px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition"
              style={
                system === item.id
                  ? { backgroundColor: 'rgba(231, 201, 138, 0.18)', color: 'var(--accent)', fontWeight: 500 }
                  : { color: 'var(--text-muted)' }
              }
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg"
          style={{ backgroundColor: 'rgba(0,0,0,0.22)', border: '1px solid var(--border-hairline)' }}
        >
          {(
            [
              { id: 'male' as const, label: '男聲' },
              { id: 'female' as const, label: '女聲' },
            ]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => tangutSynth.setPrefs({ voice: item.id })}
              className="px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition"
              style={
                voice === item.id
                  ? { backgroundColor: 'rgba(231, 201, 138, 0.18)', color: 'var(--accent)', fontWeight: 500 }
                  : { color: 'var(--text-muted)' }
              }
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg"
          style={{ backgroundColor: 'rgba(0,0,0,0.22)', border: '1px solid var(--border-hairline)' }}
        >
          {[
            { val: 0.72, label: '慢' },
            { val: 0.92, label: '常' },
            { val: 1.08, label: '快' },
          ].map((item) => (
            <button
              key={item.val}
              type="button"
              onClick={() => tangutSynth.setPrefs({ rate: item.val })}
              className="px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition"
              style={
                Math.abs(rate - item.val) < 0.05
                  ? { backgroundColor: 'rgba(231, 201, 138, 0.18)', color: 'var(--accent)', fontWeight: 500 }
                  : { color: 'var(--text-muted)' }
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
