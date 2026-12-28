import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioEngine, EqSettings } from '../../contracts.ts';
import { useServices } from '../services.ts';

export type PlayerError = 'decode' | 'not-audio' | 'unsupported' | 'play' | 'demo';

export interface Track {
  kind: 'file' | 'demo';
  name: string;
}

const AUDIO_EXTENSION = /\.(aac|aif|aiff|flac|m4a|mp3|mp4|oga|ogg|opus|wav|weba|webm)$/i;

export function isAudioFile(file: File): boolean {
  if (/^(audio|video)\//.test(file.type)) return true;
  return (file.type === '' || file.type === 'application/ogg') && AUDIO_EXTENSION.test(file.name);
}

export function usePlayer({
  settings,
  bypass,
  volume,
  loop,
}: {
  settings: EqSettings;
  bypass: boolean;
  volume: number;
  loop: boolean;
}) {
  const services = useServices();
  const [supported] = useState(() => services.isAudioSupported());
  const mediaRef = useRef<HTMLAudioElement | null>(null);
  const getMedia = useCallback(() => (mediaRef.current ??= new Audio()), []);
  const [engine, setEngine] = useState<AudioEngine | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [error, setError] = useState<PlayerError | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(false);
  const engineRef = useRef<AudioEngine | null>(null);
  const urlRef = useRef<string | null>(null);
  const requestRef = useRef(0);
  const latest = useRef({ settings, bypass, volume });

  useEffect(() => {
    latest.current = { settings, bypass, volume };
  });
  useEffect(() => engine?.setSettings(settings), [engine, settings]);
  useEffect(() => engine?.setBypass(bypass), [engine, bypass]);
  useEffect(() => engine?.setVolume(volume), [engine, volume]);
  useEffect(() => {
    getMedia().loop = loop;
  }, [getMedia, loop]);

  useEffect(() => {
    const media = getMedia();
    const onTime = () => setTime(media.currentTime);
    const onDuration = () => setDuration(Number.isFinite(media.duration) ? media.duration : 0);
    const onPlay = () => setPlaying(true);
    const onStop = () => setPlaying(false);
    const onError = () => {
      if (!urlRef.current) return;
      setPlaying(false);
      setTrack(null);
      setError('decode');
    };
    const events = [
      ['timeupdate', onTime],
      ['durationchange', onDuration],
      ['play', onPlay],
      ['pause', onStop],
      ['ended', onStop],
      ['error', onError],
    ] as const;
    for (const [name, listener] of events) media.addEventListener(name, listener);
    return () => {
      for (const [name, listener] of events) media.removeEventListener(name, listener);
    };
  }, [getMedia]);

  useEffect(
    () => () => {
      if (urlRef.current) {
        getMedia().pause();
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
      void engineRef.current?.dispose();
      engineRef.current = null;
    },
    [getMedia],
  );

  /** Only ever called from event handlers, so the context starts on a user gesture. */
  const ensureEngine = useCallback(() => {
    if (!engineRef.current) {
      const created = services.createEngine();
      created.connect(getMedia());
      created.setSettings(latest.current.settings);
      created.setBypass(latest.current.bypass);
      created.setVolume(latest.current.volume);
      engineRef.current = created;
      setEngine(created);
    }
    return engineRef.current;
  }, [services, getMedia]);

  const show = useCallback(
    (file: File, next: Track) => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const media = getMedia();
      media.pause();
      urlRef.current = URL.createObjectURL(file);
      media.src = urlRef.current;
      media.load();
      setTrack(next);
      setError(null);
      setPlaying(false);
      setTime(0);
      setDuration(0);
    },
    [getMedia],
  );

  const play = useCallback(async () => {
    try {
      const active = ensureEngine();
      await active.resume();
      await getMedia().play();
      setError(null);
    } catch (reason) {
      // AbortError: another file replaced this one before it started.
      if ((reason as Error).name === 'AbortError') return;
      setError((reason as Error).name === 'NotSupportedError' ? 'decode' : 'play');
    }
  }, [ensureEngine, getMedia]);

  const loadFile = useCallback(
    (file: File) => {
      requestRef.current++;
      setLoading(false);
      if (!supported) return setError('unsupported');
      if (!isAudioFile(file)) return setError('not-audio');
      show(file, { kind: 'file', name: file.name });
    },
    [show, supported],
  );

  const loadDemo = useCallback(async () => {
    if (!supported) return setError('unsupported');
    const request = ++requestRef.current;
    setLoading(true);
    try {
      // Created before the await, while the click still counts as a gesture.
      await ensureEngine().resume();
      const file = await services.createDemoTrack();
      if (request !== requestRef.current) return;
      show(file, { kind: 'demo', name: file.name });
      await play();
    } catch {
      if (request === requestRef.current) setError('demo');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [supported, ensureEngine, services, show, play]);

  const toggle = useCallback(() => {
    const media = getMedia();
    if (media.paused) void play();
    else media.pause();
  }, [getMedia, play]);

  const seek = useCallback(
    (seconds: number) => {
      getMedia().currentTime = seconds;
      setTime(seconds);
    },
    [getMedia],
  );

  return {
    supported,
    engine,
    track,
    error: error ?? (supported ? null : ('unsupported' as const)),
    playing,
    time,
    duration,
    loading,
    loadFile,
    loadDemo,
    toggle,
    seek,
  };
}

export type Player = ReturnType<typeof usePlayer>;
