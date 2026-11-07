"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ListMusic, Pause, Play, SkipBack, SkipForward, Volume2, X } from "lucide-react";
import GadgetPanel from "./GadgetPanel";
import type { MusicTrack } from "@/lib/music";

const VOLUME_KEY = "smartisan:music-volume";
const DEFAULT_VOLUME = 0.8;

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function isIOSDevice() {
  if (typeof navigator === "undefined") return false;
  return (
    /iP(hone|ad|od)/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** 服务端一律 false、客户端挂载后为真实结果，避免水合时渲染出不同的控件。 */
function subscribeNoop() {
  return () => {};
}

function readStoredVolume() {
  if (typeof window === "undefined") return DEFAULT_VOLUME;
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (!raw) return DEFAULT_VOLUME;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clamp01(parsed) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

/**
 * 黑胶唱盘：纯 CSS 绘制（沟槽、标签、金属唱臂）。
 * 旋转动画常驻在 .st-vinyl-disc 上，靠父级 data-playing 切换 animation-play-state，
 * 暂停时唱片停在当前角度而不是回到 0 度；唱臂的角度位移也由同一状态驱动。
 */
function Turntable({ playing }: { playing: boolean }) {
  return (
    <div
      className="st-turntable shrink-0"
      data-playing={playing ? "true" : "false"}
      aria-hidden="true"
    >
      <span className="st-platter" />
      <div className="st-vinyl-disc">
        <span className="st-vinyl-label" />
      </div>
      <span className="st-vinyl-sheen" />
      <span className="st-tonearm">
        <span className="st-tonearm-pivot" />
        <span className="st-tonearm-arm">
          <span className="st-tonearm-head" />
        </span>
      </span>
    </div>
  );
}

export default function MusicPanel({ tracks }: { tracks: MusicTrack[] }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(readStoredVolume);
  const [listOpen, setListOpen] = useState(false);
  // iOS 上音量只能由系统控制，隐藏滑杆
  const canAdjustVolume = useSyncExternalStore(
    subscribeNoop,
    () => !isIOSDevice(),
    () => false
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingRef = useRef(false);
  const autoplayNextRef = useRef(false);
  const activeTrackRef = useRef<HTMLButtonElement | null>(null);

  const track = tracks[index] ?? null;
  const total = tracks.length;

  useEffect(() => {
    if (audioRef.current && canAdjustVolume) audioRef.current.volume = volume;
  }, [volume, canAdjustVolume]);

  // 切歌：重新加载音源；只有在用户此前已点击播放时才继续播放
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.load();
    if (playingRef.current || autoplayNextRef.current) {
      autoplayNextRef.current = false;
      audio.play().catch(() => {
        playingRef.current = false;
        setPlaying(false);
      });
    }
  }, [index]);

  // 列表展开后把当前曲目滚进可视区，列表很长时也不用自己找
  useEffect(() => {
    if (listOpen) activeTrackRef.current?.scrollIntoView({ block: "nearest" });
  }, [listOpen]);

  useEffect(() => {
    if (!listOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setListOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [listOpen]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !track) return;
    if (audio.paused) {
      audio.play().catch(() => setPlaying(false));
      return;
    }
    audio.pause();
  };

  const stepTrack = (delta: number) => {
    if (total < 2) return;
    setIndex((current) => (current + delta + total) % total);
  };

  const selectTrack = (next: number) => {
    setIndex(next);
    setListOpen(false);
  };

  const handleEnded = () => {
    if (total < 2) {
      setPlaying(false);
      return;
    }
    autoplayNextRef.current = true;
    setIndex((current) => (current + 1) % total);
  };

  const handleSeek = (value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const handleVolume = (value: number) => {
    const next = clamp01(value);
    setVolume(next);
    try {
      window.localStorage.setItem(VOLUME_KEY, String(next));
    } catch {
      // 写入失败只影响偏好持久化
    }
  };

  const shownDuration = duration > 0 ? formatTime(duration) : track?.duration ?? "--:--";

  return (
    <GadgetPanel
      title="音乐"
      meta="R2"
      footer={
        <>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepTrack(-1)}
              disabled={total < 2}
              aria-label="上一曲"
              className="st-btn st-btn-icon-sm text-smartisan-muted hover:text-smartisan-ink"
            >
              <SkipBack size={12} />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              disabled={!track}
              aria-label={playing ? "暂停" : "播放"}
              className="st-btn st-btn-icon-md text-smartisan-ink"
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              onClick={() => stepTrack(1)}
              disabled={total < 2}
              aria-label="下一曲"
              className="st-btn st-btn-icon-sm text-smartisan-muted hover:text-smartisan-ink"
            >
              <SkipForward size={12} />
            </button>
          </div>

          {canAdjustVolume && track ? (
            <div className="flex items-center gap-1.5">
              <Volume2 size={12} className="text-smartisan-muted shrink-0" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={volume}
                onChange={(event) => handleVolume(Number(event.target.value))}
                aria-label="音量"
                className="st-range w-16"
              />
            </div>
          ) : (
            <span className="font-mono text-[10px] text-smartisan-faint tracking-widest">
              SELF-HOSTED
            </span>
          )}
        </>
      }
    >
      <audio
        ref={audioRef}
        src={track ? track.src : undefined}
        preload="metadata"
        onPlay={() => {
          playingRef.current = true;
          setPlaying(true);
        }}
        onPause={() => {
          playingRef.current = false;
          setPlaying(false);
        }}
        onEnded={handleEnded}
        onLoadStart={() => {
          setCurrentTime(0);
          setDuration(0);
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value)) setDuration(value);
        }}
        className="hidden"
      />

      {/* 内容区沿用旧版高度（移动端 95px），唱盘与列表都塞进这块空间，不外扩卡片 */}
      <div className="relative flex flex-1 items-center min-h-[95px]">
        <Turntable playing={playing && Boolean(track)} />

        <div className="ml-2.5 min-w-0 flex-1">
          <p className="font-serif text-[13px] font-bold leading-[16px] text-smartisan-ink truncate">
            {track?.title ?? "暂无曲目"}
          </p>
          <p className="mt-0.5 font-mono text-[9px] leading-[12px] text-smartisan-muted tracking-widest truncate">
            {track ? track.artist ?? "UNKNOWN ARTIST" : "AWAITING TRACKS"}
          </p>

          <div className="mt-0.5 flex h-6 items-center justify-between gap-2">
            <span className="font-mono text-[9px] leading-none text-smartisan-muted tabular-nums whitespace-nowrap">
              {track ? `${formatTime(currentTime)} / ${shownDuration}` : "--:-- / --:--"}
            </span>

            <button
              type="button"
              onClick={() => setListOpen((open) => !open)}
              disabled={total === 0}
              aria-label={listOpen ? "收起播放列表" : "展开播放列表"}
              aria-expanded={listOpen}
              aria-controls="music-playlist"
              className="st-btn flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 font-mono text-[9px] leading-none text-smartisan-muted hover:text-smartisan-ink disabled:opacity-40 disabled:cursor-default focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-smartisan-gold/60"
            >
              <ListMusic size={11} />
              <span className="tabular-nums">
                {String(track ? index + 1 : 0).padStart(2, "0")}/{String(total).padStart(2, "0")}
              </span>
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 1}
            step={0.1}
            value={duration > 0 ? Math.min(currentTime, duration) : 0}
            onChange={(event) => handleSeek(Number(event.target.value))}
            disabled={!track || duration <= 0}
            aria-label="播放进度"
            className="st-range mt-0 w-full"
          />
        </div>

        {/* 列表盖住内容区 + 底部操作区，展开时不改变卡片外框高度 */}
        {listOpen && total > 0 ? (
          <div
            id="music-playlist"
            className="st-tracklist animate-fadeIn absolute left-0 right-0 top-0 -bottom-[52px] z-20 flex flex-col rounded-[10px] p-1.5"
            role="group"
            aria-label="播放列表"
          >
            <div className="flex h-6 shrink-0 items-center justify-between gap-2 px-1">
              <span className="font-mono text-[9px] tracking-[0.14em] text-smartisan-muted">
                PLAYLIST
              </span>
              <span className="font-mono text-[9px] tracking-[0.14em] text-smartisan-faint tabular-nums">
                {String(total).padStart(2, "0")} TRACKS
              </span>
              <button
                type="button"
                onClick={() => setListOpen(false)}
                aria-label="收起播放列表"
                className="st-btn -mr-0.5 flex h-6 w-6 items-center justify-center rounded-md p-0 text-smartisan-muted hover:text-smartisan-ink"
              >
                <X size={11} />
              </button>
            </div>

            <ul className="mt-0.5 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
              {tracks.map((item, itemIndex) => {
                const current = itemIndex === index;
                return (
                  <li key={`${item.src}-${itemIndex}`}>
                    <button
                      type="button"
                      ref={current ? activeTrackRef : undefined}
                      onClick={() => selectTrack(itemIndex)}
                      aria-current={current ? "true" : undefined}
                      className={`group flex h-7 w-full items-center gap-2 rounded-md px-1.5 text-left transition-colors ${
                        current
                          ? "bg-smartisan-veil text-smartisan-ink"
                          : "text-smartisan-text hover:bg-smartisan-veil"
                      }`}
                    >
                      <span
                        className={`w-4 shrink-0 font-mono text-[9px] tabular-nums ${
                          current ? "text-smartisan-gold" : "text-smartisan-faint"
                        }`}
                      >
                        {String(itemIndex + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-sans text-[11px] leading-none">
                        {item.title}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          current ? "bg-smartisan-gold shadow-gold-glow" : "bg-transparent"
                        }`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </GadgetPanel>
  );
}
