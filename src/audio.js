import * as Tone from 'tone';

let piano;
let loading;

async function getPiano() {
  if (!loading) {
    piano = new Tone.Sampler({
      urls: {
        C4: 'C4.mp3',
        'D#4': 'Ds4.mp3',
        'F#4': 'Fs4.mp3',
        A4: 'A4.mp3',
        C5: 'C5.mp3',
      },
      baseUrl: `${import.meta.env.BASE_URL}samples/piano/`,
      release: 1.2,
    }).toDestination();
    loading = Tone.loaded();
  }
  try {
    await loading;
    return piano;
  } catch (error) {
    piano.dispose();
    piano = undefined;
    loading = undefined;
    throw error;
  }
}

export async function initializeAudio() {
  await Tone.start();
  await getPiano();
}

export async function playNote(midiNote) {
  await Tone.start();
  const sampler = await getPiano();
  sampler.triggerAttackRelease(Tone.Frequency(midiNote, 'midi'), 1.15);
}

export async function playNotePair(firstNote, secondNote) {
  await Tone.start();
  const sampler = await getPiano();
  const start = Tone.now() + 0.03;
  sampler.triggerAttackRelease(Tone.Frequency(firstNote, 'midi'), 0.8, start);
  sampler.triggerAttackRelease(Tone.Frequency(secondNote, 'midi'), 0.8, start + 0.92);
}
