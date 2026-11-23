/* -------------------------------------------------------------------------
   DOM ELEMENTS
   ------------------------------------------------------------------------- */
const video                = document.getElementById('video');
const videoContainer       = document.getElementById('video-container');
const errorMessageDiv      = document.getElementById('error-message');

const playerActivityPanel = document.createElement('section');
playerActivityPanel.className = 'player-activity';
playerActivityPanel.setAttribute('aria-label', 'Player activity');
playerActivityPanel.innerHTML = '<button class="player-activity-toggle" type="button" aria-expanded="false"><span class="player-activity-indicator"></span><span class="player-activity-title">PLAYER STATUS</span><span class="player-activity-latest">Waiting for playback</span><span class="player-activity-chevron" aria-hidden="true">⌄</span></button><div class="player-activity-details" hidden><div class="player-activity-heading"><span>SESSION ACTIVITY</span><span class="player-activity-live"><i></i> LIVE</span></div><ol class="player-activity-list" aria-live="polite"></ol></div>';
videoContainer.appendChild(playerActivityPanel);
const playerActivityToggle = playerActivityPanel.querySelector('.player-activity-toggle');
const playerActivityLatest = playerActivityPanel.querySelector('.player-activity-latest');
const playerActivityDetails = playerActivityPanel.querySelector('.player-activity-details');
const playerActivityList = playerActivityPanel.querySelector('.player-activity-list');
let playerActivityHideTimer = null;

playerActivityToggle.addEventListener('click', () => {
    const expanded = playerActivityToggle.getAttribute('aria-expanded') === 'true';
    playerActivityToggle.setAttribute('aria-expanded', String(!expanded));
    playerActivityDetails.hidden = expanded;
});

window.playerActivity = (message, level = 'info') => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const entry = document.createElement('li');
    entry.className = `player-activity-entry ${level}`;
    const time = document.createElement('time');
    time.textContent = timestamp;
    const text = document.createElement('span');
    text.textContent = String(message);
    entry.append(time, text);
    playerActivityList.prepend(entry);
    while (playerActivityList.children.length > 8) playerActivityList.lastElementChild.remove();

    playerActivityLatest.textContent = String(message);
    playerActivityPanel.dataset.level = level;
    playerActivityPanel.classList.add('visible');
    clearTimeout(playerActivityHideTimer);
    if (level !== 'error' && playerActivityToggle.getAttribute('aria-expanded') !== 'true') {
        playerActivityHideTimer = setTimeout(() => playerActivityPanel.classList.remove('visible'), 9000);
    }
};

const topOverlay           = document.getElementById('top-overlay');
const bottomOverlay        = document.getElementById('bottom-overlay');
const customPlayButton     = document.getElementById('custom-play-button');
const playIcon             = document.getElementById('play-icon');
const pauseIcon            = document.getElementById('pause-icon');

const volumeControlWrapper = document.getElementById('volume-control-wrapper');
const muteButton           = document.getElementById('mute-button');
const volumeLowIcon        = document.getElementById('volume-low-icon');
const volumeMediumIcon     = document.getElementById('volume-medium-icon');
const volumeHighIcon       = document.getElementById('volume-high-icon');
const volumeOffIcon        = document.getElementById('volume-off-icon');
const volumeSliderContainer= document.getElementById('volume-slider-container');
const volumeSliderTrack    = document.getElementById('volume-slider-track');
const volumeLevel          = document.getElementById('volume-level');
const volumeThumbControl   = document.getElementById('volume-thumb-control');

const seekBar              = document.getElementById('seek-bar');
const bufferIndicator      = document.getElementById('buffer-indicator');
const progressIndicator    = document.getElementById('progress-indicator');
const seekThumb            = document.getElementById('seek-thumb');
const remainingTimeDisplay = document.getElementById('remaining-time');

/* -------------------------------------------------------------------------
   SEEK BAR THUMBNAIL PREVIEW (hover + drag)
    Sprite is a fixed COLS x ROWS grid of frames. Set the sprite URL per-video
    wherever the rest of that video's metadata gets loaded.
   ------------------------------------------------------------------------- */
let thumbnailCues = [];
let thumbnailSpriteWidth = 0;
let thumbnailSpriteHeight = 0;
let thumbnailsFromApi = false;

const seekTooltip     = document.getElementById('seek-tooltip');
const seekThumbImage  = document.getElementById('seek-thumb-image');
const seekTooltipTime = document.getElementById('seek-tooltip-time');

function setThumbnailSprite(url) {
    clearTimelineThumbnails();
}

function setThumbnailVideoSource(url, cues) {
    clearTimelineThumbnails();
}

function clearTimelineThumbnails() {
    thumbnailsFromApi = false;
    thumbnailCues = [];
    thumbnailSpriteWidth = 0;
    thumbnailSpriteHeight = 0;
    seekThumbImage.style.display = 'none';
    seekThumbImage.style.backgroundImage = 'none';
    seekThumbImage.style.width = '';
    seekThumbImage.style.height = '';
    seekThumbImage.style.backgroundSize = '';
    seekThumbImage.style.backgroundPosition = '';
}

async function setThumbnailVtt(url) {
    clearTimelineThumbnails();
    if (!url) return false;

    try {
        const vttUrl = new URL(url, window.location.href).href;
        const response = await fetch(vttUrl, { cache: 'no-store' });
        if (!response.ok) return false;
        const lines = (await response.text()).split(/\r?\n/);
        const cues = [];
        let start = null;
        let end = null;

        for (const line of lines) {
            const timing = line.match(/^(\d+(?::\d+){1,2}(?:[.,]\d+)?)\s+-->\s+(\d+(?::\d+){1,2}(?:[.,]\d+)?)/);
            if (timing) {
                start = parseVttTime(timing[1].replace(',', '.'));
                end = parseVttTime(timing[2].replace(',', '.'));
                continue;
            }
            const image = line.trim().match(/^([^#\s]+)(?:#(.+))?$/);
            if (image && start !== null && end !== null) {
                const fragment = new URLSearchParams(image[2] || '');
                const xywh = (fragment.get('xywh') || '').split(',').map(Number);
                if (xywh.length !== 4 || xywh.some(value => !Number.isFinite(value))) xywh = [];
                cues.push({
                    start, end, url: new URL(image[1], vttUrl).href,
                    x: xywh[0] || 0, y: xywh[1] || 0,
                    width: xywh[2] || 0, height: xywh[3] || 0
                });
                start = null;
                end = null;
            }
        }

        if (cues.length) {
            thumbnailCues = cues;
            thumbnailsFromApi = true;
            seekThumbImage.style.backgroundImage = `url(${cues[0].url})`;

            const sprite = new Image();
            sprite.onload = () => {
                thumbnailSpriteWidth = sprite.naturalWidth;
                thumbnailSpriteHeight = sprite.naturalHeight;
            };
            sprite.src = cues[0].url;
            return true;
        }
        return false;
    } catch (error) {
        console.warn('[ThumbnailVtt] Failed to load thumbnail track:', error.message);
        return false;
    }
}

function parseVttTime(value) {
    const parts = value.split(':').map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function updateThumbnailFrame(hoverTime) {
    if (!video.duration || !isFinite(video.duration) || !thumbnailCues.length) {
        seekThumbImage.style.display = 'none';
        return;
    }
    const displayW = seekThumbImage.offsetWidth || (window.innerWidth <= 600 ? 120 : 160);
    let low = 0;
    let high = thumbnailCues.length - 1;
    let cue = thumbnailCues[0];

    while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        const candidate = thumbnailCues[middle];
        if (hoverTime < candidate.start) {
            high = middle - 1;
        } else if (hoverTime >= candidate.end) {
            low = middle + 1;
        } else {
            cue = candidate;
            break;
        }
    }

    if (low > high) {
        cue = thumbnailCues[Math.max(0, Math.min(low, thumbnailCues.length - 1))];
    }

    const cueWidth = cue.width || thumbnailSpriteWidth || 160;
    const cueHeight = cue.height || thumbnailSpriteHeight || 90;
    const scale = displayW / cueWidth;
    const spriteWidth = thumbnailSpriteWidth || Math.max(...thumbnailCues.map(item => item.x + item.width));
    const spriteHeight = thumbnailSpriteHeight || Math.max(...thumbnailCues.map(item => item.y + item.height));
    seekThumbImage.style.width = `${displayW}px`;
    seekThumbImage.style.height = `${cueHeight * scale}px`;
    seekThumbImage.style.backgroundSize = `${spriteWidth * scale}px ${spriteHeight * scale}px`;
    seekThumbImage.style.backgroundPosition = `${-cue.x * scale}px ${-cue.y * scale}px`;
}

// Shared by hover and drag so the tooltip behaves identically either way
function showSeekTooltip(clientX, time) {
    const rect = seekBar.getBoundingClientRect();
    let pos = clientX - rect.left;
    pos = Math.max(0, Math.min(pos, rect.width));
    const tipHalfW = seekTooltip.offsetWidth / 2;
    const clampedLeft = Math.max(tipHalfW, Math.min(pos, rect.width - tipHalfW));
    seekTooltip.style.left = `${clampedLeft}px`;
    seekTooltipTime.textContent = formatTime(time);
    updateThumbnailFrame(time);
    if (thumbnailCues.length) {
        seekThumbImage.style.display = 'block';
    } else {
        seekThumbImage.style.display = 'none';
    }
    seekTooltip.classList.add('visible');
}
function hideSeekTooltip() {
    seekTooltip.classList.remove('visible');
}

const fullscreenButton     = document.getElementById('fullscreen-button');
const fullscreenEnterIcon  = document.getElementById('fullscreen-enter-icon');
const fullscreenExitIcon   = document.getElementById('fullscreen-exit-icon');

const skipBackwardButton   = document.getElementById('skip-backward-button');
const skipForwardButton    = document.getElementById('skip-forward-button');

const loadingIndicator     = document.getElementById('loading-indicator');

const audioSubtitleToggle  = document.getElementById('audio-subtitle-toggle');
const audioSubtitleMenu    = document.getElementById('audio-subtitle-menu');
const audioList            = document.getElementById('audio-list');
const subtitleList         = document.getElementById('subtitle-list');

const centerPlayPauseOverlay = document.getElementById('center-play-pause-overlay');
const centerPlayPauseButton  = document.getElementById('center-play-pause-button');
const centerPlayIcon        = document.getElementById('center-play-icon');
const centerPauseIcon       = document.getElementById('center-pause-icon');

const mobileSkipBackwardButton = document.getElementById('mobile-skip-backward-button');
const mobileSkipForwardButton  = document.getElementById('mobile-skip-forward-button');

/* -------------------------------------------------------------------------
   DOUBLE-TAP SKIP + LEFT/RIGHT HINT
   ------------------------------------------------------------------------- */
let lastTap = 0;
videoContainer.addEventListener('touchend', e => {
    const now = Date.now();
    if (now - lastTap < 350) {
        const rect = video.getBoundingClientRect();
        const x = e.changedTouches[0].clientX - rect.left;
        if (x < rect.width / 2) {
            handleSkipBackward();
        } else {
            handleSkipForward();
        }
    }
    lastTap = now;
});

function handleSkipBackward() {
    video.currentTime = Math.max(0, video.currentTime - 10);
    resetInactivityTimer();
}
function handleSkipForward() {
    video.currentTime = Math.min(video.duration, video.currentTime + 10);
    resetInactivityTimer();
}

/* -------------------------------------------------------------------------
   PLAYBACKâ€‘SPEED UI
   ------------------------------------------------------------------------- */
const speedButton   = document.getElementById('speed-button');
const speedList     = document.getElementById('speed-list');

const SPEED_OPTIONS = [
    { label: '0.25x', value: 0.25 },
    { label: '0.5x',  value: 0.5 },
    { label: '0.75x', value: 0.75 },
    { label: 'Normal',value: 1 },
    { label: '1.25x', value: 1.25 },
    { label: '1.5x',  value: 1.5 },
    { label: '1.75x', value: 1.75 },
    { label: '2x',    value: 2 }
];

/* -------------------------------------------------------------------------
   STATE & CONFIG
   ------------------------------------------------------------------------- */
const urlParams   = new URLSearchParams(window.location.search);

let resolvedUrl   = null;   /* set once we know the final HLS URL */
let resolvedStreamReferer = 'https://embed.filmu.in/';
let resolvedUsesLocalProxy = false;
let hlsInstance   = null;
let isHlsJsMode   = false;
let inactivityTimer;
const INACTIVITY_TIMEOUT = 3000;

let isSeeking        = false;
let isVolumeAdjusting = false;
let lastKnownVolume   = 0.5;

let seekingPointerId = null;

/* resumeâ€‘progress */
let videoStorageKey   = null;
let hasRestoredPosition = false;
let saveProgressInterval = null;

/* -------------------------------------------------------------------------
   LOCATION-BASED AUDIO AUTO-SELECTION
   Uses Cloudflare Pages' same-origin /cdn-cgi/trace endpoint to determine
   the visitor country, then selects the best matching HLS audio track.
   ------------------------------------------------------------------------- */
let _userCountry = null;
let _userCountryPromise = null;
let _audioAutoApplied = false;

const COUNTRY_AUDIO_PREFERENCES = {
    // English-first regions
    US: ['en'], GB: ['en'], IE: ['en'], AU: ['en'], NZ: ['en'],
    CA: ['en', 'fr'], SG: ['en', 'zh'], PH: ['en', 'tl'],
    ZA: ['en'], NG: ['en'], GH: ['en'], KE: ['en'], UG: ['en'],

    // India / South Asia
    IN: ['hi', 'en'], NP: ['hi', 'en'], BD: ['bn', 'hi', 'en'],
    PK: ['ur', 'hi', 'en'], LK: ['si', 'ta', 'en'],

    // Spanish-speaking regions
    ES: ['es'], MX: ['es'], AR: ['es'], CL: ['es'], CO: ['es'],
    PE: ['es'], VE: ['es'], EC: ['es'], BO: ['es'], PY: ['es'],
    UY: ['es'], CR: ['es'], PA: ['es'], DO: ['es'], GT: ['es'],
    HN: ['es'], SV: ['es'], NI: ['es'], CU: ['es'],

    // Portuguese
    BR: ['pt'], PT: ['pt'],

    // French
    FR: ['fr'], BE: ['fr', 'nl'], LU: ['fr', 'de'],
    MC: ['fr'], CH: ['fr', 'de', 'it'],

    // German / Italian
    DE: ['de'], AT: ['de'], IT: ['it'],

    // East Asia
    JP: ['ja'], KR: ['ko'], CN: ['zh'], TW: ['zh'], HK: ['zh', 'en'],
    MO: ['zh', 'en'],

    // Southeast Asia
    ID: ['id', 'en'], MY: ['ms', 'en'], TH: ['th', 'en'],
    VN: ['vi', 'en'], KH: ['km', 'en'], MM: ['my', 'en'],

    // Middle East
    SA: ['ar'], AE: ['ar', 'en'], QA: ['ar', 'en'], KW: ['ar', 'en'],
    BH: ['ar', 'en'], OM: ['ar', 'en'], JO: ['ar', 'en'],
    IQ: ['ar', 'en'], EG: ['ar', 'en'], MA: ['ar', 'fr', 'en'],
    DZ: ['ar', 'fr', 'en'], TN: ['ar', 'fr', 'en'],

    // Slavic / Eastern Europe
    RU: ['ru'], UA: ['uk', 'ru', 'en'], PL: ['pl', 'en'],
    CZ: ['cs', 'en'], SK: ['sk', 'en'], HU: ['hu', 'en'],
    RO: ['ro', 'en'], BG: ['bg', 'en'], GR: ['el', 'en'],
    TR: ['tr', 'en']
};

function normalizeAudioLanguage(value) {
    if (!value) return '';
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/_/g, '-')
        .split('-')[0];
}

function getAudioTrackLanguage(track) {
    const lang = normalizeAudioLanguage(track?.lang || track?.language);
    if (lang) return lang;

    const name = String(track?.name || track?.label || '').trim().toLowerCase();

    const nameMap = [
        ['english', 'en'], ['hindi', 'hi'], ['urdu', 'ur'],
        ['bengali', 'bn'], ['spanish', 'es'], ['french', 'fr'],
        ['german', 'de'], ['italian', 'it'], ['portuguese', 'pt'],
        ['russian', 'ru'], ['ukrainian', 'uk'], ['polish', 'pl'],
        ['japanese', 'ja'], ['korean', 'ko'], ['chinese', 'zh'],
        ['arabic', 'ar'], ['turkish', 'tr'], ['thai', 'th'],
        ['vietnamese', 'vi'], ['indonesian', 'id'], ['malay', 'ms'],
        ['filipino', 'tl'], ['tagalog', 'tl'], ['telugu', 'te'],
        ['tamil', 'ta'], ['kannada', 'kn'], ['malayalam', 'ml'],
        ['marathi', 'mr'], ['gujarati', 'gu'], ['punjabi', 'pa'],
        ['bhojpuri', 'bho'], ['nepali', 'ne']
    ];

    const match = nameMap.find(([label]) => name === label || name.includes(label));
    return match ? match[1] : '';
}

async function getUserCountry() {
    if (_userCountryPromise) return _userCountryPromise;

    _userCountryPromise = (async () => {
        try {
            // Cloudflare Pages/Workers exposes the visitor country as "loc=XX".
            const res = await fetch('https://vidout.pages.dev/cdn-cgi/trace', {
                method: 'GET',
                cache: 'no-store',
                credentials: 'same-origin'
            });

            if (!res.ok) throw new Error(`trace HTTP ${res.status}`);

            const trace = await res.text();
            const match = trace.match(/^loc=([A-Za-z]{2})$/m);

            _userCountry = match ? match[1].toUpperCase() : null;

            console.log(
                '[Location Audio] Cloudflare country:',
                _userCountry || 'unknown'
            );

            return _userCountry;
        } catch (err) {
            console.warn('[Location Audio] Could not read /cdn-cgi/trace:', err.message);
            _userCountry = null;
            return null;
        }
    })();

    return _userCountryPromise;
}

function getPreferredAudioLanguages(country) {
    const preferences = COUNTRY_AUDIO_PREFERENCES[country];
    // English is the universal fallback when the country is unknown.
    return preferences && preferences.length ? preferences : ['en'];
}

async function applyLocationBasedAudio(hls) {
    if (!hls || !Array.isArray(hls.audioTracks) || !hls.audioTracks.length) {
        return -1;
    }

    if (_audioAutoApplied) {
        return hls.audioTrack;
    }

    const country = await getUserCountry();
    if (_audioAutoApplied) return hls.audioTrack;
    const preferences = getPreferredAudioLanguages(country);

    let selectedIndex = -1;
    let selectedScore = -1;

    hls.audioTracks.forEach((track, index) => {
        const lang = getAudioTrackLanguage(track);
        const name = String(track?.name || '').toLowerCase();

        preferences.forEach((preferred, preferenceIndex) => {
            const normalizedPreferred = normalizeAudioLanguage(preferred);
            if (!normalizedPreferred) return;

            let score = -1;

            if (lang === normalizedPreferred) {
                // Earlier languages in the country preference list win.
                score = 1000 - (preferenceIndex * 100);
            } else if (name.includes(normalizedPreferred)) {
                score = 500 - (preferenceIndex * 100);
            }

            // Prefer a normal/original audio track over commentary/descriptive
            // tracks when both have the same language.
            if (score >= 0) {
                if (/commentary|description|descriptive|audio description|ad/i.test(name)) {
                    score -= 25;
                }
                if (/original|main|primary/i.test(name)) {
                    score += 10;
                }
            }

            if (score > selectedScore) {
                selectedScore = score;
                selectedIndex = index;
            }
        });
    });

    // If the preferred language is not available, keep the manifest's normal
    // behavior but prefer English before falling back to the first track.
    if (selectedIndex === -1) {
        selectedIndex = hls.audioTracks.findIndex(track =>
            getAudioTrackLanguage(track) === 'en'
        );
    }

    if (selectedIndex === -1) selectedIndex = 0;

    hls.audioTrack = selectedIndex;
    _audioAutoApplied = true;

    const selected = hls.audioTracks[selectedIndex];
    console.log(
        `[Location Audio] ${country || 'unknown'} â†’ ${getAudioTrackLanguage(selected) || 'unknown'} â†’ ${selected?.name || `Track ${selectedIndex}`}`
    );

    return selectedIndex;
}

function applyNativeAudioSelection() {
    const tracks = video.audioTracks ? Array.from(video.audioTracks) : [];
    if (!tracks.length || _audioAutoApplied) return;

    const country = _userCountry;
    const preferences = getPreferredAudioLanguages(country);
    let selectedIndex = -1;

    for (const preferred of preferences) {
        selectedIndex = tracks.findIndex(track => {
            const lang = getAudioTrackLanguage(track);
            const name = String(track?.label || track?.language || '').toLowerCase();
            return lang === normalizeAudioLanguage(preferred) ||
                   name.includes(String(preferred).toLowerCase());
        });
        if (selectedIndex !== -1) break;
    }

    if (selectedIndex === -1) {
        selectedIndex = tracks.findIndex(track => getAudioTrackLanguage(track) === 'en');
    }
    if (selectedIndex === -1) selectedIndex = 0;

    tracks.forEach((track, index) => { track.enabled = index === selectedIndex; });
    _audioAutoApplied = country !== null;

    console.log(
        `[Location Audio] ${country || 'unknown'} -> ${getAudioTrackLanguage(tracks[selectedIndex]) || 'unknown'}`
    );
}

/* -------------------------------------------------------------------------
   INTRODB TIMESTAMPS
   ------------------------------------------------------------------------- */
const INTRODB_API = 'https://api.theintrodb.org/v3/media';

/* Holds the parsed timestamp data for the current media item.
   Shape mirrors the API response: { intro, recap, credits, preview } â€”
   each an array of { start_ms, end_ms } objects (nulls possible). */
let _introdbData = null;

/* The active skip segment currently being shown to the user, or null.
   Shape: { type: 'intro'|'recap'|'credits'|'preview', end_ms: number } */
let _activeSkipSegment = null;

/* language mapping */
const languageCodeMap = {
    'eng':'English','en':'English','und':'Undefined',
    'hin':'Hindi','hi':'Hindi',
    'tel':'Telugu','te':'Telugu',
    'tam':'Tamil','ta':'Tamil',
    'kan':'Kannada','kn':'Kannada',
    'spa':'Spanish','es':'Spanish',
    'fre':'French','fr':'French',
    'ger':'German','de':'German',
    'ita':'Italian','it':'Italian',
    'jpn':'Japanese','ja':'Japanese',
    'por':'Portuguese','pt':'Portuguese',
    'rus':'Russian','ru':'Russian',
    'zho':'Chinese','zh':'Chinese',
    'ara':'Arabic','ar':'Arabic',
    'kor':'Korean','ko':'Korean','tl':'Filipino','id':'Indonesian','km':'Khmer','ms':'Malay'
};
function getFullLanguageName(code) {
    if (!code) return '';
    const lc = code.toLowerCase();
    return languageCodeMap[lc] || code.charAt(0).toUpperCase() + code.slice(1);
}
