import { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';

type MusicTrack = {
  title: string;
  src: string;
};

const INITIAL_VOLUME = 0.18;

const PLAYLIST: MusicTrack[] = [
  {
    title: 'USC Alpha Welcome Music',
    src: '/assets/audio/usc-alpha-welcome-music1.mp3',
  },

  // Track 2 can be added here later.
  // Upload its MP3 to public/assets/audio, then add its title and URL.
];

export default function WelcomeMusicExperience() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const continueButtonRef = useRef<HTMLButtonElement>(null);

  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(INITIAL_VOLUME);
  const [isMuted, setIsMuted] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  const [resumeAfterTrackChange, setResumeAfterTrackChange] = useState(false);

  const currentTrack = PLAYLIST[currentTrackIndex] ?? PLAYLIST[0];

  // First attempt audible autoplay. Browsers that block it show the welcome modal.
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    audio.volume = INITIAL_VOLUME;
    audio.muted = false;

    let isActive = true;

    const attemptAutoplay = async () => {
      try {
        await audio.play();

        if (isActive) {
          setShowWelcome(false);
          setPlaybackError(false);
        }
      } catch {
        if (isActive) {
          setShowWelcome(true);
        }
      }
    };

    void attemptAutoplay();

    return () => {
      isActive = false;
    };
  }, []);

  // Focus a clear choice when the browser-blocked fallback appears.
  useEffect(() => {
    if (showWelcome) {
      continueButtonRef.current?.focus();
    }
  }, [showWelcome]);

  // Resume playback after moving to the next playlist track.
  useEffect(() => {
    if (!resumeAfterTrackChange) {
      return;
    }

    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    let isActive = true;

    const resumeNextTrack = async () => {
      try {
        audio.volume = volume;
        audio.muted = isMuted;
        audio.load();
        await audio.play();

        if (isActive) {
          setPlaybackError(false);
        }
      } catch {
        if (isActive) {
          setIsPlaying(false);
          setPlaybackError(true);
          setShowWelcome(true);
        }
      } finally {
        if (isActive) {
          setResumeAfterTrackChange(false);
        }
      }
    };

    void resumeNextTrack();

    return () => {
      isActive = false;
    };
  }, [resumeAfterTrackChange, volume, isMuted]);

  const handleEnterWithMusic = async () => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    audio.volume = volume;
    audio.muted = isMuted;
    setPlaybackError(false);

    try {
      await audio.play();
      setShowWelcome(false);
    } catch {
      setPlaybackError(true);
    }
  };

  const handleContinueWithoutMusic = () => {
    const audio = audioRef.current;

    audio?.pause();
    setShowWelcome(false);
    setPlaybackError(false);
  };

  const handlePlayPause = async () => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    if (!audio.paused) {
      audio.pause();
      return;
    }

    audio.volume = volume;
    audio.muted = isMuted;
    setPlaybackError(false);

    try {
      await audio.play();
      setShowWelcome(false);
    } catch {
      setPlaybackError(true);
      setShowWelcome(true);
    }
  };

  const handleMuteToggle = () => {
    const audio = audioRef.current;
    const nextMuted = !isMuted;

    if (audio) {
      audio.muted = nextMuted;
    }

    setIsMuted(nextMuted);
  };

  const handleVolumeChange = (nextVolume: number) => {
    const safeVolume = Math.min(1, Math.max(0, nextVolume));

    if (audioRef.current) {
      audioRef.current.volume = safeVolume;
    }

    setVolume(safeVolume);
  };

  const handleTrackEnded = () => {
    if (PLAYLIST.length <= 1) {
      return;
    }

    setResumeAfterTrackChange(true);
    setCurrentTrackIndex((index) => (index + 1) % PLAYLIST.length);
  };

  return (
    <>
      <audio
        ref={audioRef}
        src={currentTrack.src}
        preload="auto"
        loop={PLAYLIST.length === 1}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={handleTrackEnded}
        onError={() => {
          setIsPlaying(false);
          setPlaybackError(true);
          setShowWelcome(true);
        }}
        aria-hidden="true"
      />

      {showWelcome && (
        <div className="welcome-music-backdrop">
          <section
            className="welcome-music-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-music-title"
            aria-describedby="welcome-music-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                handleContinueWithoutMusic();
              }
            }}
          >
            <div className="welcome-music-emblem" aria-hidden="true">
              <Music2 size={29} strokeWidth={1.8} />
            </div>

            <p className="welcome-music-kicker">
              A Digital Legacy · Since 1990
            </p>

            <h2 id="welcome-music-title">
              Welcome to USC Alpha
            </h2>

            <p className="welcome-music-greeting">
              Welcome, Brother and Friend!
            </p>

            <p
              id="welcome-music-description"
              className="welcome-music-description"
            >
              Step into the USC Alpha Digital Legacy. Would you like to
              experience the website with our welcome music?
            </p>

            {playbackError && (
              <p className="welcome-music-error" role="alert">
                The music could not be started. Please try again or continue
                without music.
              </p>
            )}

            <div className="welcome-music-modal-actions">
              <button
                type="button"
                className="welcome-music-enter-button"
                onClick={() => void handleEnterWithMusic()}
              >
                <Play size={17} fill="currentColor" />
                Enter with Music
              </button>

              <button
                ref={continueButtonRef}
                type="button"
                className="welcome-music-silent-button"
                onClick={handleContinueWithoutMusic}
              >
                Continue Without Music
              </button>
            </div>

            <p className="welcome-music-note">
              You can pause, mute, or adjust the volume anytime.
            </p>
          </section>
        </div>
      )}

      {!showWelcome && (
        <div
          className="welcome-music-player"
          role="region"
          aria-label="USC Alpha background music controls"
        >
          <div className="welcome-music-track">
            <span className="welcome-music-player-emblem" aria-hidden="true">
              <Music2 size={19} />
            </span>

            <span className="welcome-music-track-details">
              <strong>USC Alpha Music</strong>
              <span>{currentTrack.title}</span>
            </span>
          </div>

          <button
            type="button"
            className="welcome-music-control-button"
            onClick={() => void handlePlayPause()}
            aria-label={isPlaying ? 'Pause background music' : 'Play background music'}
            title={isPlaying ? 'Pause music' : 'Play music'}
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="welcome-music-control-button"
            onClick={handleMuteToggle}
            aria-label={isMuted ? 'Unmute background music' : 'Mute background music'}
            aria-pressed={isMuted}
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted || volume === 0 ? (
              <VolumeX size={19} />
            ) : (
              <Volume2 size={19} />
            )}
          </button>

          <div className="welcome-music-volume">
            <label className="welcome-music-visually-hidden" htmlFor="welcome-music-volume">
              Music volume
            </label>

            <input
              id="welcome-music-volume"
              type="range"
              min="0"
              max="100"
              step="1"
              value={Math.round(volume * 100)}
              onChange={(event) =>
                handleVolumeChange(Number(event.currentTarget.value) / 100)
              }
              aria-valuetext={`${Math.round(volume * 100)} percent`}
            />

            <span>{Math.round(volume * 100)}%</span>
          </div>

          <span className="welcome-music-visually-hidden" aria-live="polite">
            {isPlaying ? 'Background music playing' : 'Background music paused'}
          </span>
        </div>
      )}
    </>
  );
}