
import { getStore } from '@netlify/blobs';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const hash = token =>
  createHash('sha256').update(token).digest('hex');

const valid = token =>
  typeof token === 'string' &&
  /^[a-f0-9]{48}$/.test(token);

const matches = (token, storedHash) =>
  valid(token) &&
  typeof storedHash === 'string' &&
  /^[a-f0-9]{64}$/.test(storedHash) &&
  timingSafeEqual(
    Buffer.from(hash(token), 'hex'),
    Buffer.from(storedHash, 'hex')
  );

const reply = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: {'Cache-Control':'no-store'}
  });

export default async req => {
  try {
    const store = getStore({
      name:'cake-v8',
      consistency:'strong'
    });

    const room = new URL(req.url)
      .searchParams.get('room');

    if (!room) {
      if (req.method === 'GET') {
        await store.get('health');
        return reply({ok:true});
      }

      if (req.method === 'POST') {
        const body = await req.json();

        if (body.action !== 'create') {
          return reply({error:'잘못된 요청'},400);
        }

        const room = randomBytes(16).toString('hex');
        const admin = randomBytes(24).toString('hex');

        await store.setJSON('rooms/' + room, {
          adminHash:hash(admin)
        });

        return reply({room,admin},201);
      }

      return reply({error:'지원하지 않는 요청'},405);
    }

    if (!/^[a-f0-9]{32}$/.test(room)) {
      return reply({error:'잘못된 케이크 링크'},400);
    }

    const meta = await store.get('rooms/' + room, {
      type:'json'
    });

    if (!meta) {
      return reply({error:'케이크를 찾을 수 없어요.'},404);
    }

    const prefix = 'notes/' + room + '/';

    if (req.method === 'GET') {
      const items = [];

      for await (const page of store.list({
        prefix,
        paginate:true
      })) {
        for (const blob of page.blobs) {
          const item = await store.get(blob.key, {
            type:'json'
          });

          if (item) {
            const {id,memo,author,color} = item;
            items.push({id,memo,author,color});
          }
        }
      }

      items.sort((a,b) => a.id.localeCompare(b.id));

      return reply({notes:items});
    }

    if (!['POST','DELETE'].includes(req.method)) {
      return reply({error:'지원하지 않는 요청'},405);
    }

    const e = await req.json();

    if (
      !e ||
      typeof e.id !== 'string' ||
      !/^[a-z0-9]{1,40}$/.test(e.id)
    ) {
      return reply({error:'잘못된 메모'},400);
    }

    if (req.method === 'POST') {
      if (
        !valid(e.token) ||
        typeof e.memo !== 'string' ||
        !e.memo.trim() ||
        e.memo.length > 50 ||
        typeof e.author !== 'string' ||
        !e.author.trim() ||
        e.author.length > 12 ||
        !Number.isInteger(e.color) ||
        e.color < 0 ||
        e.color > 5
      ) {
        return reply({error:'메모 입력을 확인해 주세요.'},400);
      }

      const old = await store.get(prefix + e.id, {
        type:'json'
      });

      if (old) {
        return matches(e.token,old.tokenHash)
          ? reply({ok:true})
          : reply({error:'메모 충돌'},409);
      }

      await store.setJSON(prefix + e.id, {
        id:e.id,
        memo:e.memo,
        author:e.author,
        color:e.color,
        tokenHash:hash(e.token)
      });

      return reply({ok:true},201);
    }

    const old = await store.get(prefix + e.id, {
      type:'json'
    });

    if (!old) {
      return reply({ok:true});
    }

    if (
      !matches(e.token,old.tokenHash) &&
      !matches(e.admin,meta.adminHash)
    ) {
      return reply({error:'삭제 권한이 없어요.'},403);
    }

    await store.delete(prefix + e.id);

    return reply({ok:true});

  } catch(e) {
    console.error('cake API',e);
    return reply({error:'서버 저장소 오류'},503);
  }
};
