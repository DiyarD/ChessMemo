// Paste this in browser console to debug lines

(async () => {
  // First get the DB version
  const infoReq = indexedDB.databases();
  const dbs = await infoReq;
  const chessmemoDb = dbs.find(d => d.name === 'chessmemo');
  const version = chessmemoDb ? chessmemoDb.version : 1;
  console.log('DB version:', version);

  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('chessmemo', version);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });

  const lines = await new Promise((resolve, reject) => {
    const tx = db.transaction('lines', 'readonly');
    const req = tx.objectStore('lines').getAll();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });

  const cards = await new Promise((resolve, reject) => {
    const tx = db.transaction('moveCards', 'readonly');
    const req = tx.objectStore('moveCards').getAll();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });

  // Find the specific line from bug
  const line = lines.find(l => l.id === '1987682e-5dbe-455c-b385-bd05cc25ca57');
  if (line) {
    console.log('=== BUGGY LINE ===');
    console.log('title:', line.title);
    console.log('playerColor:', line.playerColor);
    console.log('startFen:', line.startFen);
    console.log('startFen turn:', line.startFen.split(' ')[1]);
    console.log('moves:', line.moves);
    console.log('parentId:', line.parentId);
    console.log('parentMoveIndex:', line.parentMoveIndex);

    const lineCards = cards.filter(c => c.lineId === line.id).sort((a,b) => a.moveIndex - b.moveIndex);
    console.log('Cards:');
    lineCards.forEach(c => {
      console.log(`  moveIndex ${c.moveIndex}: ${c.expectedMoves[0]}`);
    });
  }

  // All variations
  console.log('\n=== VARIATIONS ===');
  lines.filter(l => l.parentId).forEach(v => {
    const parent = lines.find(l => l.id === v.parentId);
    console.log(`"${v.title}"`);
    console.log(`  parent: "${parent?.title}"`);
    console.log(`  branch at parent moveIndex: ${v.parentMoveIndex} (${parent?.moves[v.parentMoveIndex]})`);
    console.log(`  startFen turn: ${v.startFen.split(' ')[1]}`);
    console.log(`  playerColor: ${v.playerColor}`);
    console.log(`  moves: ${v.moves}`);
  });
})();
