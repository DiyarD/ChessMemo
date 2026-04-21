// Debug script to inspect lines and their cards in IndexedDB

const DB_NAME = 'chessmemo';
const DB_VERSION = 1;

async function main() {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });

  // Get all lines
  const lines = await getAllFromStore(db, 'lines');
  console.log('=== ALL LINES ===\n');
  lines.forEach(line => {
    console.log(`Line: ${line.id}`);
    console.log(`  title: ${line.title}`);
    console.log(`  playerColor: ${line.playerColor}`);
    console.log(`  startFen: ${line.startFen}`);
    console.log(`  moves: ${JSON.stringify(line.moves)}`);
    console.log(`  parentId: ${line.parentId || '(none)'}`);
    console.log(`  parentMoveIndex: ${line.parentMoveIndex ?? '(none)'}`);
    console.log('');
  });

  // Get all move cards
  const cards = await getAllFromStore(db, 'moveCards');
  console.log('=== ALL MOVE CARDS ===\n');
  cards.forEach(card => {
    console.log(`Card: ${card.id}`);
    console.log(`  lineId: ${card.lineId}`);
    console.log(`  moveIndex: ${card.moveIndex}`);
    console.log(`  expectedMoves: ${JSON.stringify(card.expectedMoves)}`);
    console.log('');
  });

  // Check for the specific line from the bug
  const buggyLine = lines.find(l => l.id === '1987682e-5dbe-455c-b385-bd05cc25ca57');
  if (buggyLine) {
    console.log('=== BUGGY LINE DETAILS ===\n');
    console.log(`Line: ${buggyLine.id}`);
    console.log(`  title: ${buggyLine.title}`);
    console.log(`  playerColor: ${buggyLine.playerColor}`);
    console.log(`  startFen: ${buggyLine.startFen}`);
    console.log(`  FEN turn: ${buggyLine.startFen.split(' ')[1]}`);
    console.log(`  moves: ${JSON.stringify(buggyLine.moves)}`);

    const lineCards = cards.filter(c => c.lineId === buggyLine.id);
    console.log(`  Cards (${lineCards.length}):`);
    lineCards.forEach(c => {
      const isWhiteTurn = c.moveIndex % 2 === 0;
      const expectedTurn = isWhiteTurn ? 'w' : 'b';
      console.log(`    moveIndex ${c.moveIndex} (${isWhiteTurn ? 'white' : 'black'}): ${c.expectedMoves[0]} - Expected FEN turn: ${expectedTurn}`);
    });
  }

  // Check for variation relationships
  console.log('=== VARIATIONS ===\n');
  const parentIds = new Set(lines.map(l => l.parentId).filter(Boolean));
  lines.filter(l => l.parentId).forEach(v => {
    const parent = lines.find(l => l.id === v.parentId);
    console.log(`Variation: "${v.title}"`);
    console.log(`  Parent: "${parent?.title}" (${v.parentId})`);
    console.log(`  Branch at moveIndex: ${v.parentMoveIndex}`);
    console.log(`  Parent moves at that index: ${parent?.moves[v.parentMoveIndex]}`);
    console.log(`  Variation startFen turn: ${v.startFen.split(' ')[1]}`);
    console.log('');
  });
}

function getAllFromStore(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

main().catch(console.error);
