const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const rawPrefix = 'https://raw.githubusercontent.com/merteren97/AtrisStream-Sources/main/';
const repoVersion = '2.0.0';
const schemaVersion = 2;
const repoDescription = 'Official native-streaming media source plugins for AtrisStream Desktop, Android TV, webOS TV and mobile.';

const providers = [
  {
    id: 'racz',
    description: 'Turkish & English movies, TV series, and anime with native HLS/MP4 playback and subtitles.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.1.3'
  },
  {
    id: 'cno',
    description: 'English anime catalog with native multi-audio and subtitled HLS playback.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.1.3'
  },
  {
    id: 'tranimeizle',
    description: 'Turkish-subtitled anime catalog with native HLS playback via TRAnimeİzle.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  },
  {
    id: 'hdfull720pizle',
    description: 'Turkish-dubbed and subtitled movies and TV series with native HLS playback via 720pizle.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  },
  {
    id: 'movy',
    description: 'Turkish & English movies, TV series, and anime with native HLS/MP4 playback and subtitles via Movy.sx.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  },
  {
    id: 'reanime',
    description: 'English & Japanese anime with native FlixCloud HLS playback and subtitles via ReAnime.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  },
  {
    id: 'animex',
    description: 'English & Japanese anime with native FlixCloud HLS playback and subtitles via AnimeX.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  },
  {
    id: 'vumeto',
    description: 'English movies and TV series with native HLS playback via Vumeto.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  },
  {
    id: 'bingr',
    description: 'English & Turkish movies and TV series with native multi-audio HLS playback via Bingr.',
    status: 'stable',
    playbackMode: 'native',
    minAppVersion: '0.2.5'
  }
];

function toLf(text) {
  return text.replace(/\r\n/g, '\n');
}

function sha256Hex(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function parseManifest(script, relative) {
  const match = script.match(/(?:var|let|const)\s+manifest\s*=\s*(\{[\s\S]*?\})\s*;/);
  if (!match) {
    throw new Error(`Missing strict JSON-compatible manifest in ${relative}`);
  }
  return JSON.parse(match[1]);
}

function buildOutputs() {
  const indexPath = path.join(root, 'repo.json');
  const existingIndex = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const files = new Map();

  const entries = providers.map(provider => {
    const relative = 'plugins/' + provider.id + '.js';
    const fullPath = path.join(root, relative);
    const script = toLf(fs.readFileSync(fullPath, 'utf8'));
    files.set(relative, script);

    const manifest = parseManifest(script, relative);
    return {
      id: manifest.id,
      name: manifest.name,
      supportedTypes: manifest.supportedTypes,
      languages: manifest.languages,
      version: manifest.version,
      description: provider.description,
      driverType: 'JS_PLUGIN',
      manifestUrl: rawPrefix + relative,
      status: provider.status,
      playbackMode: provider.playbackMode,
      minAppVersion: provider.minAppVersion,
      sha256: sha256Hex(script)
    };
  });

  const nextIndex = {
    schemaVersion,
    name: existingIndex.name || 'AtrisStream Sources',
    version: repoVersion,
    description: repoDescription,
    homepage: existingIndex.homepage || 'https://github.com/merteren97/AtrisStream-Sources',
    sources: entries
  };

  files.set('repo.json', toLf(JSON.stringify(nextIndex, null, 2) + '\n'));
  return files;
}

function checkOutputs(files) {
  const drifted = [];
  for (const [relative, expected] of files.entries()) {
    const fullPath = path.join(root, relative);
    if (!fs.existsSync(fullPath)) {
      drifted.push(`${relative} (missing on disk)`);
      continue;
    }
    const actual = fs.readFileSync(fullPath, 'utf8');
    if (actual !== expected) {
      drifted.push(`${relative} (content or line-ending mismatch)`);
    }
  }
  return drifted;
}

function writeOutputs(files) {
  for (const [relative, content] of files.entries()) {
    const fullPath = path.join(root, relative);
    fs.mkdirSync(path.dirname(fullPath), {recursive: true});
    fs.writeFileSync(fullPath, content, 'utf8');
  }
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const files = buildOutputs();
  if (args.has('--check')) {
    const drifted = checkOutputs(files);
    if (drifted.length > 0) {
      console.error('Build drift detected. Run `node scripts/build-plugins.cjs` to regenerate:');
      for (const item of drifted) {
        console.error('  - ' + item);
      }
      process.exit(1);
    }
    console.log('All plugins and repo.json are up to date.');
  } else {
    writeOutputs(files);
    console.log(`Generated ${files.size} files (repo.json v${repoVersion}, schemaVersion ${schemaVersion}).`);
  }
}

module.exports = {buildOutputs, checkOutputs, writeOutputs, sha256Hex};
