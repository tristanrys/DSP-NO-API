// ===================================================
//  AudiVo — script.js
//  Uses Xenova/nllb-200-distilled-600M
//  ONE model supports ALL languages: Korean, Mandarin,
//  Japanese, Tagalog, and more.
//  Runs 100% in the browser. No API. No key.
// ===================================================

import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js';

env.allowLocalModels  = false;
env.allowRemoteModels = true;

// ===== NLLB language codes (required by this model) =====
const nllbCode = {
  'en': 'eng_Latn',
  'ko': 'kor_Hang',
  'zh': 'zho_Hans',
  'ja': 'jpn_Jpan',
  'tl': 'tgl_Latn'
};

// ===== Web Speech API language codes =====
const speechCode = {
  'en': 'en-US',
  'ko': 'ko-KR',
  'zh': 'zh-CN',
  'ja': 'ja-JP',
  'tl': 'fil-PH'
};

// Cache the loaded pipeline — only load once
let translator = null;

async function getTranslator(onProgress) {
  if (translator) return translator;

  translator = await pipeline(
    'translation',
    'Xenova/nllb-200-distilled-600M',
    {
      progress_callback: (p) => {
        if (onProgress && p.status === 'progress' && p.total) {
          const pct = Math.round((p.loaded / p.total) * 100);
          onProgress(`⬇️ Loading AI model... ${pct}%`);
        }
      }
    }
  );

  return translator;
}

// ===== TRANSLATE (runs fully in browser) =====
async function translateText(text, from, to, onProgress) {
  if (from === to) return text;

  const pipe = await getTranslator(onProgress);

  const result = await pipe(text, {
    src_lang: nllbCode[from],
    tgt_lang: nllbCode[to],
    max_new_tokens: 256
  });

  return result[0].translation_text;
}

// ===== GENERATE WAVEFORM BARS =====
function makeBars(containerId, count = 80) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const bar = document.createElement('div');
    bar.className = 'bar';
    container.appendChild(bar);
  }
}

makeBars('tts-bars');
makeBars('stt-bars');

// ===== SCREEN NAVIGATION =====
window.showScreen = function(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(name).classList.add('active');
};

// ===== ANIMATE WAVEFORM BARS =====
function animateBars(containerId, on) {
  document.querySelectorAll('#' + containerId + ' .bar').forEach(bar => {
    if (on) bar.classList.add('animating');
    else bar.classList.remove('animating');
  });
}

// ===== TEXT TO SPEECH =====
// Flow: Type English → AI translates locally → browser speaks it
window.runTTS = async function() {
  const text   = document.getElementById('tts-input').value.trim();
  const lang   = document.getElementById('tts-lang').value || 'en';
  const status = document.getElementById('tts-status');

  if (!text) { status.textContent = 'Please enter some text first.'; return; }
  if (!('speechSynthesis' in window)) { status.textContent = 'TTS not supported in this browser.'; return; }

  // English — speak directly, no translation needed
  if (lang === 'en') { speakText(text, 'en-US', status); return; }

  status.textContent = '🔄 Preparing AI model...';
  animateBars('tts-bars', true);

  try {
    const translated   = await translateText(text, 'en', lang, (msg) => { status.textContent = msg; });
    status.textContent = `📝 "${translated}"`;
    speakText(translated, speechCode[lang], status);
  } catch (err) {
    status.textContent = '⚠️ ' + err.message;
    animateBars('tts-bars', false);
  }
};

function speakText(text, lang, status) {
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang  = lang;

  const voices = window.speechSynthesis.getVoices();
  const match  = voices.find(v => v.lang === lang) ||
                 voices.find(v => v.lang.startsWith(lang.split('-')[0]));
  if (match) utterance.voice = match;

  utterance.onstart = () => animateBars('tts-bars', true);
  utterance.onend   = () => { status.textContent = '✓ Done!'; animateBars('tts-bars', false); };
  utterance.onerror = (e) => { status.textContent = '⚠️ Speech error: ' + e.error; animateBars('tts-bars', false); };

  if (voices.length === 0) {
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.speak(utterance);
  } else {
    window.speechSynthesis.speak(utterance);
  }
}

// ===== SPEECH TO TEXT =====
// Flow: Speak in selected language → transcribe → AI translates to English
let recognition = null;
let isListening = false;

window.runSTT = function() {
  const lang   = document.getElementById('stt-lang').value || 'en';
  const status = document.getElementById('stt-status');
  const output = document.getElementById('stt-output');

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { status.textContent = 'Speech Recognition not supported in this browser.'; return; }
  if (isListening) { recognition.stop(); return; }

  recognition                 = new SpeechRecognition();
  recognition.lang            = speechCode[lang] || 'en-US';
  recognition.interimResults  = true;
  recognition.maxAlternatives = 1;
  recognition.continuous      = false;

  recognition.onstart = () => {
    isListening        = true;
    status.textContent = '🎤 Listening... (speak now)';
    output.value       = '';
    animateBars('stt-bars', true);
  };

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
    output.value = transcript;
  };

  recognition.onend = async () => {
    isListening = false;
    animateBars('stt-bars', false);

    const transcript = output.value.trim();
    if (!transcript) { status.textContent = 'No speech detected. Try again.'; return; }
    if (lang === 'en') { status.textContent = '✓ Done!'; return; }

    status.textContent = '🔄 Translating to English...';
    try {
      const translated   = await translateText(transcript, lang, 'en', (msg) => { status.textContent = msg; });
      output.value       = translated;
      status.textContent = '✓ Done!';
    } catch (err) {
      status.textContent = '⚠️ ' + err.message;
    }
  };

  recognition.onerror = (e) => {
    isListening = false;
    animateBars('stt-bars', false);
    status.textContent = e.error === 'not-allowed'
      ? 'Microphone access denied. Please allow microphone permissions.'
      : '⚠️ Error: ' + e.error;
  };

  recognition.start();
};