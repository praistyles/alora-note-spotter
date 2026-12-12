import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import { initializeAudio, playNote, playNotePair } from './audio.js';

const WHITE_NOTES = [60, 62, 64, 65, 67, 69, 71, 72];
const ALL_NOTES = Array.from({ length: 13 }, (_, index) => 60 + index);
const WHITE_KEYS = [
  { note: 60, key: 'A' },
  { note: 62, key: 'S' },
  { note: 64, key: 'D' },
  { note: 65, key: 'F' },
  { note: 67, key: 'G' },
  { note: 69, key: 'H' },
  { note: 71, key: 'J' },
  { note: 72, key: 'K' },
];
const BLACK_KEYS = [
  { note: 61, key: 'W', after: 0 },
  { note: 63, key: 'E', after: 1 },
  { note: 66, key: 'T', after: 3 },
  { note: 68, key: 'Y', after: 4 },
  { note: 70, key: 'U', after: 5 },
];
const STORAGE_KEY = 'alora-note-spotter.stats';
const LABELS = {
  solfege: ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'So', 'So♯', 'La', 'La♯', 'Ti', 'Do'],
  letter: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B', 'C'],
};

function readStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      bestScore: Number.isInteger(saved.bestScore) ? saved.bestScore : 0,
      streak: Number.isInteger(saved.streak) ? saved.streak : 0,
      levelTwoUnlocked: saved.levelTwoUnlocked === true,
    };
  } catch (error) {
    console.error('Could not read saved progress:', error);
    return { bestScore: 0, streak: 0, levelTwoUnlocked: false };
  }
}

function noteName(note, labelStyle) {
  const names = LABELS[labelStyle];
  return names[note - 60];
}

function BrandLogo() {
  return (
    <span className={styles.brandLogo}>
      <img src={`${import.meta.env.BASE_URL}alora-academy-logo.jpeg`} alt="Alora Academy logo" />
    </span>
  );
}

function SoundIcon({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={className}>
      <path d="M3 8v4h3l4 3V5L6 8H3Z" fill="currentColor" />
      <path d="M13 7a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function App() {
  const [stats, setStats] = useState(readStats);
  const [mode, setMode] = useState('quiz');
  const [level, setLevel] = useState(1);
  const [labelStyle, setLabelStyle] = useState('solfege');
  const [gameStatus, setGameStatus] = useState('idle');
  const [questionNumber, setQuestionNumber] = useState(1);
  const [currentNote, setCurrentNote] = useState(null);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [lastLearned, setLastLearned] = useState(null);
  const [practiceWeak, setPracticeWeak] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [storageError, setStorageError] = useState('');
  const transitionRef = useRef(null);
  const missesRef = useRef([]);
  const scoreRef = useRef(0);

  const progress = gameStatus === 'playing' || gameStatus === 'revealed'
    ? (questionNumber / 10) * 100
    : 0;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
      setStorageError('');
    } catch (error) {
      console.error('Could not save progress:', error);
      setStorageError('Progress could not be saved on this device.');
    }
  }, [stats]);

  const reportAudioError = useCallback((error) => {
    console.error('Could not play piano audio:', error);
    setAudioError('Sound could not start. Tap a key again or check your device audio settings.');
  }, []);

  const playSafely = useCallback((note) => {
    setAudioError('');
    playNote(note).catch(reportAudioError);
  }, [reportAudioError]);

  useEffect(() => {
    if (gameStatus === 'playing' && feedback === null && currentNote !== null) {
      playSafely(currentNote);
    }
  }, [currentNote, feedback, gameStatus, playSafely]);

  useEffect(() => () => window.clearTimeout(transitionRef.current), []);

  const pickNextNote = useCallback((weakNotes = [], selectedLevel = level) => {
    const available = selectedLevel === 1 ? WHITE_NOTES : ALL_NOTES;
    if (practiceWeak && weakNotes.length > 0 && Math.random() < 0.65) {
      const pool = weakNotes.filter((note) => available.includes(note));
      if (pool.length > 0) return pool[Math.floor(Math.random() * pool.length)];
    }
    return available[Math.floor(Math.random() * available.length)];
  }, [level, practiceWeak]);

  const startRound = async (selectedLevel = level) => {
    setAudioError('');
    try {
      await initializeAudio();
      setLevel(selectedLevel);
      setScore(0);
      scoreRef.current = 0;
      setQuestionNumber(1);
      setMisses([]);
      missesRef.current = [];
      setFeedback(null);
      setCurrentNote(pickNextNote([], selectedLevel));
      setGameStatus('playing');
    } catch (error) {
      reportAudioError(error);
    }
  };

  const finishRound = useCallback((finalScore) => {
    setGameStatus('summary');
    setFeedback(null);
    setStats((previous) => ({
      ...previous,
      bestScore: Math.max(previous.bestScore, finalScore),
      streak: previous.streak,
      levelTwoUnlocked: previous.levelTwoUnlocked || (level === 1 && finalScore >= 8),
    }));
  }, [level]);

  const advanceRound = useCallback(() => {
    if (questionNumber >= 10) {
      finishRound(scoreRef.current);
      return;
    }
    setQuestionNumber((previous) => previous + 1);
    setCurrentNote(pickNextNote(missesRef.current.map((item) => item.note)));
    setFeedback(null);
  }, [finishRound, pickNextNote, questionNumber]);

  const chooseKey = useCallback((note) => {
    if (mode === 'learn') {
      setLastLearned(note);
      playSafely(note);
      return;
    }
    if (gameStatus !== 'playing' || feedback !== null || currentNote === null) return;

    if (note === currentNote) {
      const nextScore = scoreRef.current + 1;
      scoreRef.current = nextScore;
      setScore(nextScore);
      setFeedback('correct');
      setStats((previous) => ({ ...previous, streak: previous.streak + 1 }));
    } else {
      const updatedMisses = [...missesRef.current, { note: currentNote, guessed: note }];
      missesRef.current = updatedMisses;
      setMisses(updatedMisses);
      setFeedback('wrong');
      setStats((previous) => ({ ...previous, streak: 0 }));
      setAudioError('');
      playNotePair(note, currentNote).catch(reportAudioError);
    }

    if (note === currentNote) {
      transitionRef.current = window.setTimeout(advanceRound, 900);
    }
  }, [advanceRound, currentNote, feedback, gameStatus, mode, playSafely, reportAudioError]);

  const continueAfterAnswer = useCallback(() => {
    if (feedback === 'wrong') advanceRound();
  }, [advanceRound, feedback]);

  const replayNote = useCallback(() => {
    if (gameStatus === 'playing' && currentNote !== null) playSafely(currentNote);
    else if (mode === 'learn' && lastLearned !== null) playSafely(lastLearned);
  }, [currentNote, gameStatus, lastLearned, mode, playSafely]);

  useEffect(() => {
    const keyNotes = new Map([
      ...WHITE_KEYS.map(({ note, key }) => [key.toLowerCase(), note]),
      ...BLACK_KEYS.map(({ note, key }) => [key.toLowerCase(), note]),
    ]);
    const handleKeyDown = (event) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        replayNote();
        return;
      }
      const note = keyNotes.get(event.key.toLowerCase());
      if (note !== undefined && (level === 2 || mode === 'learn' || WHITE_NOTES.includes(note))) chooseKey(note);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [chooseKey, level, mode, replayNote]);

  const setActiveMode = (nextMode) => {
    if (nextMode === mode) return;
    window.clearTimeout(transitionRef.current);
    setMode(nextMode);
    setGameStatus('idle');
    setFeedback(null);
    setAudioError('');
  };

  const selectLevel = (nextLevel) => {
    window.clearTimeout(transitionRef.current);
    setLevel(nextLevel);
    setGameStatus('idle');
    setFeedback(null);
    setScore(0);
    scoreRef.current = 0;
    setQuestionNumber(1);
    setMisses([]);
    missesRef.current = [];
  };

  const displayName = (note) => {
    const name = noteName(note, labelStyle);
    return note === 72 ? `${name}′` : name;
  };

  const currentKeyStatus = (note) => {
    if (feedback === 'correct' && note === currentNote) return 'correct';
    if (feedback === 'wrong' && note === currentNote) return 'answer';
    if (feedback === 'wrong' && missesRef.current[missesRef.current.length - 1]?.guessed === note) return 'wrong';
    return '';
  };

  const canPlayBlackKeys = level === 2 || mode === 'learn';
  const completedStars = score >= 9 ? 3 : score >= 7 ? 2 : 1;

  return (
    <div className={styles.appShell}>
      <header className={styles.header}>
        <a className={styles.brand} href="/" aria-label="Alora Note Spotter home">
          <BrandLogo />
          <span>alora<span className={styles.brandLight}> note spotter</span></span>
        </a>
        <div className={styles.headerStats}>
          <div className={styles.statPill} aria-label={`Current streak: ${stats.streak}`}>
            <span className={styles.streakSymbol} aria-hidden="true">↗</span>
            <span className={styles.statNumber}>{stats.streak}</span>
            <span className={styles.statCaption}>streak</span>
          </div>
          <div className={styles.statPill} aria-label={`Best score: ${stats.bestScore} out of 10`}>
            <span className={styles.bestSymbol} aria-hidden="true">★</span>
            <span className={styles.statNumber}>{stats.bestScore}<small>/10</small></span>
            <span className={styles.statCaption}>best</span>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.intro}>
          <div className={styles.eyebrow}><span /> LISTEN &amp; FIND</div>
          <h1>Find the note.</h1>
          <p>Listen closely, then choose a key.</p>
        </div>

        <section className={styles.practiceCard} aria-label="Note practice">
          <div className={styles.cardTop}>
            <div className={styles.modeTabs} role="tablist" aria-label="Practice mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'quiz'}
                className={`${styles.modeTab} ${mode === 'quiz' ? styles.activeTab : ''}`}
                onClick={() => setActiveMode('quiz')}
              >Quiz</button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'learn'}
                className={`${styles.modeTab} ${mode === 'learn' ? styles.activeTab : ''}`}
                onClick={() => setActiveMode('learn')}
              >Learn</button>
            </div>
            <button
              type="button"
              className={styles.labelSwitch}
              onClick={() => setLabelStyle((value) => value === 'solfege' ? 'letter' : 'solfege')}
              aria-label={`Switch note names to ${labelStyle === 'solfege' ? 'C D E' : 'Do Re Mi'}`}
            >
              <span className={styles.switchText}>{labelStyle === 'solfege' ? 'Do Re Mi' : 'C D E'}</span>
              <span className={`${styles.switchTrack} ${labelStyle === 'letter' ? styles.switchOn : ''}`} aria-hidden="true"><span /></span>
            </button>
          </div>

          {mode === 'quiz' ? (
            <div className={styles.gameArea}>
              {gameStatus === 'summary' ? (
                <div className={styles.summary}>
                  <div className={styles.summaryStars} aria-label={`${completedStars} stars`}>
                    {[1, 2, 3].map((star) => <span key={star} className={star <= completedStars ? styles.starFilled : ''}>★</span>)}
                  </div>
                  <div className={styles.eyebrow}>ROUND COMPLETE</div>
                  <h2>{score} <span>/ 10</span></h2>
                  <p className={styles.summaryMessage}>
                    {score >= 8 && level === 1
                      ? 'Lovely work. Level 2 is ready.'
                      : score >= 8 ? 'Lovely listening.' : 'Keep listening. You’re getting closer.'}
                  </p>
                  {misses.length > 0 ? (
                    <div className={styles.missedNotes}>
                      <p>Notes to practise</p>
                      <div className={styles.missedChips}>
                        {[...new Set(misses.map(({ note }) => note))].map((note) => (
                          <span key={note}>{displayName(note)}</span>
                        ))}
                      </div>
                    </div>
                  ) : <p className={styles.perfectNote}>No missed notes this round.</p>}
                  <div className={styles.summaryActions}>
                    {level === 1 && stats.levelTwoUnlocked && (
                      <button type="button" className={styles.secondaryButton} onClick={() => startRound(2)}>
                        Try level 2
                      </button>
                    )}
                    <button type="button" className={styles.primaryButton} onClick={() => startRound()}>Play again <span aria-hidden="true">→</span></button>
                  </div>
                </div>
              ) : (
                <>
                  <div className={styles.quizHeading}>
                    <div>
                      <div className={styles.roundLabel}>ROUND <strong>{String(questionNumber).padStart(2, '0')}</strong><span> / 10</span></div>
                      <div className={styles.progressTrack} role="progressbar" aria-label="Round progress" aria-valuenow={questionNumber} aria-valuemin="1" aria-valuemax="10">
                        <span style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                    <div className={styles.levelPicker} aria-label="Choose level">
                      <button type="button" className={level === 1 ? styles.selectedLevel : ''} onClick={() => selectLevel(1)}>01</button>
                      <button
                        type="button"
                        className={level === 2 ? styles.selectedLevel : ''}
                        disabled={!stats.levelTwoUnlocked}
                        aria-label={stats.levelTwoUnlocked ? 'Level 2' : 'Level 2 locked'}
                        title={stats.levelTwoUnlocked ? 'Level 2' : 'Score 8 out of 10 to unlock'}
                        onClick={() => selectLevel(2)}
                      >{stats.levelTwoUnlocked ? '02' : <span aria-hidden="true">⌑</span>}</button>
                    </div>
                  </div>
                  {gameStatus === 'idle' ? (
                    <div className={styles.readyState}>
                      <div className={styles.listenGlyph}><SoundIcon /></div>
                      <h2>Ready when you are.</h2>
                      <p>Ten notes. Take your time.</p>
                      <div className={styles.readyActions}>
                        <button type="button" className={styles.primaryButton} onClick={startRound}>Start round <span aria-hidden="true">→</span></button>
                        <button
                          type="button"
                          className={styles.referenceButton}
                          onClick={() => { setAudioError(''); playNote(60).catch(reportAudioError); }}
                        ><SoundIcon /> Play Do first</button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.quizPrompt} aria-live="polite">
                      <div className={`${styles.feedbackLine} ${feedback === 'correct' ? styles.feedbackCorrect : ''} ${feedback === 'wrong' ? styles.feedbackWrong : ''}`}>
                        {feedback === 'correct' ? <><span className={styles.feedbackIcon}>✓</span> That's right</>
                          : feedback === 'wrong' ? <><span className={styles.feedbackIcon}>×</span> Not quite</>
                            : 'Which key was that?'}
                      </div>
                      {feedback === 'wrong' && (
                        <>
                          <p className={styles.feedbackDetail}>
                            The correct key is <strong>{displayName(currentNote)}</strong>. Ready for the next question?
                          </p>
                          <button type="button" className={styles.primaryButton} onClick={continueAfterAnswer}>
                            Next question <span aria-hidden="true">→</span>
                          </button>
                        </>
                      )}
                      <button type="button" className={styles.replayButton} onClick={replayNote} aria-label="Play the note again">
                        <SoundIcon /> Play again
                      </button>
                    </div>
                  )}
                  {practiceWeak && (
                    <div className={styles.practiceHint}>Missed notes will come around more often.</div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className={styles.learnPrompt}>
              <div className={styles.learnNote}>
                <span className={styles.learnNoteLabel}>TAP A KEY TO HEAR IT</span>
                <strong>{lastLearned !== null ? displayName(lastLearned) : '—'}</strong>
                <span className={styles.learnOctave}>{lastLearned !== null ? `NOTE ${lastLearned}` : 'Your note will appear here'}</span>
              </div>
              <div className={styles.learnReference}>
                <span>Get to know each sound, one note at a time.</span>
                <button type="button" className={styles.referenceButton} onClick={() => { setAudioError(''); playNote(60).catch(reportAudioError); }}>
                  <SoundIcon /> Play Do first
                </button>
              </div>
            </div>
          )}

          <div className={styles.keyboardWrap}>
            <div className={styles.keyboard} aria-label={`${level === 1 ? 'Eight white keys' : 'Thirteen piano keys'}`}>
              <div className={styles.whiteKeys}>
                {WHITE_KEYS.map(({ note, key }, index) => {
                  const keyStatus = currentKeyStatus(note);
                  return (
                    <button
                      type="button"
                      key={note}
                      className={`${styles.whiteKey} ${keyStatus ? styles[keyStatus] : ''} ${mode === 'learn' && lastLearned === note ? styles.learnSelected : ''}`}
                      onClick={() => chooseKey(note)}
                      aria-label={`${displayName(note)}, keyboard key ${key}`}
                    >
                      <span className={styles.keyHint}>{key}</span>
                      <span className={styles.keyLabel}>{displayName(note)}</span>
                      {note === currentNote && feedback === 'wrong' && <span className={styles.answerMarker}>✓</span>}
                      {keyStatus === 'wrong' && <span className={styles.wrongMarker}>×</span>}
                      {index === 0 && <span className={styles.octaveLabel}>C4</span>}
                      {note === 72 && <span className={styles.octaveLabel}>C5</span>}
                    </button>
                  );
                })}
              </div>
              <div className={styles.blackKeys}>
                {BLACK_KEYS.map(({ note, key, after }) => {
                  const isVisible = canPlayBlackKeys;
                  const keyStatus = currentKeyStatus(note);
                  return (
                    <button
                      type="button"
                      key={note}
                      tabIndex={isVisible ? 0 : -1}
                      aria-hidden={!isVisible}
                      className={`${styles.blackKey} ${isVisible ? styles.blackVisible : ''} ${keyStatus ? styles[keyStatus] : ''}`}
                      style={{ '--key-position': after }}
                      onClick={() => chooseKey(note)}
                      aria-label={`${displayName(note)}, keyboard key ${key}`}
                    >
                      <span className={styles.blackKeyHint}>{key}</span>
                      <span className={styles.blackKeyLabel}>{displayName(note)}</span>
                      {note === currentNote && feedback === 'wrong' && <span className={styles.answerMarker}>✓</span>}
                      {keyStatus === 'wrong' && <span className={styles.wrongMarker}>×</span>}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className={styles.keyboardFooter}>
              <span>{mode === 'learn' ? 'EXPLORE · ALL NOTES' : level === 1 ? 'LEVEL 1 · WHITE KEYS' : 'LEVEL 2 · ALL NOTES'}</span>
              <span className={styles.keyboardLegend}>Keys A–K <i /> Space to replay</span>
            </div>
          </div>
          {(audioError || storageError) && <p className={styles.audioError} role="alert">{audioError || storageError}</p>}
        </section>

        <div className={styles.bottomBar}>
          <label className={styles.weakToggle}>
            <input type="checkbox" checked={practiceWeak} onChange={(event) => setPracticeWeak(event.target.checked)} />
            <span className={styles.checkBox} aria-hidden="true">{practiceWeak ? '✓' : ''}</span>
            <span>Practise my weak notes</span>
          </label>
          <span className={styles.bottomDivider} />
          <span className={styles.unlockNote}>
            {stats.levelTwoUnlocked ? 'Level 2 unlocked' : 'Score 8/10 to unlock level 2'}
          </span>
        </div>
        <footer className={styles.footer}>A little practice, a better ear.</footer>
      </main>
    </div>
  );
}

export default App;
