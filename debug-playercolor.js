// Debug script for playerColor logic

const playerColors = ['white', 'black', 'both'];

console.log('=== spawnMoveCards (shouldCard logic) ===\n');

playerColors.forEach(linePc => {
  console.log(`Line playerColor: ${linePc}`);
  for (let i = 0; i < 6; i++) {
    const shouldCard = (i) => {
      if (linePc === 'both') return true;
      const isWhiteTurn = i % 2 === 0; // 0=white, 1=black, 2=white...
      return linePc === 'white' ? isWhiteTurn : !isWhiteTurn;
    };
    const isWhiteTurn = i % 2 === 0;
    const hasCard = shouldCard(i);
    console.log(`  moveIndex ${i} (${isWhiteTurn ? 'white' : 'black'} turn): card=${hasCard ? 'YES' : 'NO'}`);
  }
  console.log('');
});

console.log('=== useReviewSession playerColor logic ===\n');

playerColors.forEach(linePc => {
  console.log(`Line playerColor: ${linePc}`);
  for (let moveIndex = 0; moveIndex < 6; moveIndex++) {
    const playerColor = (() => {
      const mc = { moveIndex };
      const linePc2 = linePc;
      if (linePc2 === 'both') return mc.moveIndex % 2 === 0 ? 'white' : 'black';
      if (linePc2 === 'white' && mc.moveIndex % 2 !== 0) return 'black';
      if (linePc2 === 'black' && mc.moveIndex % 2 === 0) return 'white';
      return linePc2;
    })();
    console.log(`  moveIndex ${moveIndex}: playerColor=${playerColor}`);
  }
  console.log('');
});

console.log('=== Test scenario: user set to "white" only ===\n');
console.log('If line playerColor is "white", only even moveIndexes should have cards.');
console.log('But if a card exists at odd moveIndex, playerColor would show "black".');
console.log('This would happen if: cards were created BEFORE line playerColor was set to "white".');
