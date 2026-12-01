
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

function client() {
  const $ = id => document.getElementById(id);
  const colors = ['#fff0ac','#ffd3df','#dceec2','#cbeaff','#e7d6fa','#fffdf5'];
  const base = '/.netlify/functions/cake';
  const room = new URLSearchParams(location.search).get('room') || '';
  const endpoint = base + '?room=' + encodeURIComponent(room);
  const key = 'dukkep-v8:' + room;

  let selected = 0;
  let entries = [];
  let online = false;
  let busy = false;
  let current = null;
  let syncing = false;

  function read(k, fallback) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function write(k, value) {
    localStorage.setItem(k, JSON.stringify(value));
  }

  const admin = read(key + ':admin', '');
  const tokens = read(key + ':tokens', {});

  function random() {
    return Array.from(
      crypto.getRandomValues(new Uint8Array(24)),
      x => x.toString(16).padStart(2,'0')
    ).join('');
  }

  async function api(url, method = 'GET', body) {
    const r = await fetch(url, {
      method,
      cache: 'no-store',
      headers: {'Content-Type':'application/json'},
      body: body === undefined ? undefined : JSON.stringify(body)
    });

    const data = await r.json();

    if (!r.ok) {
      throw new Error(data.error || '서버 연결 오류');
    }

    return data;
  }

  const create = document.createElement('button');
  create.type = 'button';
  create.className = 'secondary';
  create.textContent = '＋ 새로운 케이크 만들기';
  $('share').after(create);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'secondary';
  del.textContent = '메모 삭제하기';
  del.style.color = '#a52b32';
  del.style.display = 'none';
  $('cheer').after(del);

  function controls() {
    $('plant').disabled = !online || busy;
    $('share').disabled = !online;
    create.disabled = busy;
    del.disabled = busy;
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.append(t);
    setTimeout(() => t.remove(), 2400);
  }

  function preview() {
    $('preview').style.background = colors[selected];
    $('pm').textContent = $('memo').value || '나의 소중한 성취';
    $('pa').textContent = '- ' + ($('author').value || '작성자') + ' -';

    [...$('swatches').children].forEach((b,i) =>
      b.setAttribute('aria-pressed', i === selected)
    );
  }

  $('swatches').replaceChildren();

  colors.forEach((c,i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.background = c;
    b.setAttribute('aria-label',
      ['노랑','분홍','초록','파랑','보라','아이보리'][i]
    );

    b.onclick = () => {
      selected = i;
      preview();
    };

    $('swatches').append(b);
  });

  $('memo').oninput = preview;
  $('author').oninput = preview;
  preview();

  const positions = [
    ...[33,42,51,60,69].map((x,i) => ({
      x, y:64.0+0.9*Math.sin(Math.PI*i/4),
      w:8.9, paperH:'11.2cqw', stick:'6.2cqw', z:6
    })),
    ...[35,44,53,62,71].map((x,i) => ({
      x, y:60.3+0.6*Math.sin(Math.PI*i/4),
      w:8.5, paperH:'10.8cqw', stick:'14.8cqw', z:4
    })),
    ...[38,47,56,65].map((x,i) => ({
      x, y:56.8+0.4*Math.sin(Math.PI*i/3),
      w:8.1, paperH:'10.2cqw', stick:'22cqw', z:2
    }))
  ];

  function render() {
    $('notes').replaceChildren();
    $('list').replaceChildren();

    $('count').textContent =
      entries.length + '개의 성취가 모였어요';

    entries.slice(0,positions.length).forEach((e,i) => {
      const pos = positions[i];
      const b = document.createElement('button');

      b.type = 'button';
      b.className = 'topper';
      b.style.left = pos.x + '%';
      b.style.top = pos.y + '%';
      b.style.setProperty('--w',pos.w+'%');
      b.style.setProperty('--paperH',pos.paperH);
      b.style.setProperty('--stick',pos.stick);
      b.style.setProperty('--z',pos.z);

      const paper = document.createElement('span');
      paper.className = 'paper';
      paper.style.background = colors[e.color] || colors[0];

      const memo = document.createElement('span');
      memo.className = 'memo';
      memo.textContent = e.memo;

      const author = document.createElement('small');
      author.textContent = e.author;

      paper.append(memo,author);

      const stick = document.createElement('div');
      stick.className = 'stick';

      b.append(paper,stick);
      b.onclick = () => openDetail(e);
      $('notes').append(b);
    });

    if (entries.length) {
      const h = document.createElement('h2');
      h.textContent = '우리의 성취 모아보기';
      h.style.fontSize = '18px';
      $('list').append(h);
    }

    entries.forEach(e => {
      const d = document.createElement('button');

      d.type = 'button';
      d.className = 'entry';
      d.style.setProperty('--color',colors[e.color] || colors[0]);
      d.textContent = e.memo;

      const s = document.createElement('small');
      s.textContent = e.author;

      d.append(s);
      d.onclick = () => openDetail(e);
      $('list').append(d);
    });
  }

  function openDetail(e) {
    current = e;
    $('detailMemo').textContent = e.memo;
    $('detailAuthor').textContent = '- ' + e.author + ' -';

    del.style.display =
      admin || tokens[e.id] ? 'block' : 'none';

    $('detail').showModal();
  }

  $('closeDetail').onclick = () => $('detail').close();

  $('cheer').onclick = () => {
    $('detail').close();
    toast('소중한 성취를 축하해요! ♥');
    confetti();
  };

  function confetti() {
    for (let i=0;i<28;i++) {
      const d = document.createElement('i');
      d.className = 'confetti';
      d.style.cssText =
        `left:${Math.random()*100}%;width:8px;height:12px;background:${colors[i%6]};animation-delay:${Math.random()*.35}s`;

      document.body.append(d);
      setTimeout(() => d.remove(),2000);
    }
  }

  del.onclick = async () => {
    if (!current || busy) return;
    if (!confirm('이 메모를 삭제할까요?')) return;

    busy = true;
    controls();

    try {
      await api(endpoint,'DELETE',{
        id:current.id,
        token:tokens[current.id] || '',
        admin
      });

      entries = entries.filter(e => e.id !== current.id);
      delete tokens[current.id];

      write(key+':tokens',tokens);

      render();
      $('detail').close();
      toast('메모를 삭제했어요.');

    } catch(e) {
      toast('삭제 실패: '+e.message);
    } finally {
      busy = false;
      controls();
      sync();
    }
  };

  $('add').onclick = () => {
    $('editor').scrollIntoView({behavior:'smooth'});
    $('memo').focus();
  };

  $('form').onsubmit = e => {
    e.preventDefault();
    $('plant').click();
  };

  $('plant').onclick = async () => {
    if (!online || busy) return;

    const memo = $('memo').value.trim();
    const author = $('author').value.trim();

    if (!memo || !author) {
      $('status').textContent = '성취와 작성자를 모두 입력해 주세요.';
      return;
    }

    const item = {
      id:Date.now().toString(36)+random().slice(0,16),
      memo,
      author,
      color:selected
    };

    const token = random();

    busy = true;
    controls();

    try {
      tokens[item.id] = token;
      write(key+':tokens',tokens);

      await api(endpoint,'POST',{...item,token});

      entries.push(item);
      render();

      $('form').reset();
      selected = 0;
      preview();

      $('status').textContent = '케이크에 성취를 꽂았어요!';
      $('scene').scrollIntoView({behavior:'smooth'});

      toast('케이크에 성취를 꽂았어요!');
      confetti();

    } catch(e) {
      $('status').textContent = '저장 실패: '+e.message;
    } finally {
      busy = false;
      controls();
      sync();
    }
  };

  create.onclick = async () => {
    if (busy) return;

    if (room && !confirm('새로운 케이크를 만들까요? 기존 케이크는 유지됩니다.')) {
      return;
    }

    busy = true;
    controls();

    try {
      const data = await api(base,'POST',{action:'create'});

      write('dukkep-v8:'+data.room+':admin',data.admin);

      location.href = location.pathname+'?room='+data.room;

    } catch(e) {
      $('mode').textContent = '케이크 생성 실패: '+e.message;
      busy = false;
      controls();
    }
  };

  $('share').onclick = async () => {
    if (!online) return;

    const url = location.origin+location.pathname+
      '?room='+encodeURIComponent(room);

    try {
      await navigator.clipboard.writeText(url);
      toast('친구 초대 링크를 복사했어요!');
    } catch {
      prompt('친구에게 보낼 초대 링크',url);
    }
  };

  async function sync() {
    if (!online || busy || syncing) return;

    syncing = true;

    try {
      const data = await api(endpoint);

      if (!busy && Array.isArray(data.notes)) {
        entries = data.notes;
        render();

        $('mode').textContent =
          '공유 케이크 · '+(admin?'개설자 모드':'참여자 모드');
      }

    } catch(e) {
      $('mode').textContent = '동기화 실패: '+e.message;
    } finally {
      syncing = false;
    }
  }

  async function init() {
    render();
    controls();

    try {
      if (!room) {
        await api(base);

        $('mode').textContent =
          '새로운 케이크를 만들어 친구들을 초대해 보세요!';

        return;
      }

      const data = await api(endpoint);

      if (!Array.isArray(data.notes)) {
        throw new Error('서버 응답 오류');
      }

      entries = data.notes;
      online = true;
      render();

      $('mode').textContent =
        '공유 케이크 · '+(admin?'개설자 모드':'참여자 모드');

      setInterval(sync,4000);
      window.addEventListener('focus',sync);

    } catch(e) {
      $('mode').textContent = '서버 연결 실패: '+e.message;
    } finally {
      controls();
    }
  }

  init();
}

const original = readFileSync('index.html','utf8');
const start = original.lastIndexOf('<script>');
const end = original.indexOf('</script>',start);

if (start < 0 || end < 0) {
  throw new Error('Original script not found');
}

const updated =
  original.slice(0,start) +
  '<script>(' + client.toString() + ')();</script>' +
  original.slice(end+9);

mkdirSync('dist',{recursive:true});
writeFileSync('dist/index.html',updated);

console.log('Cake website updated successfully');
