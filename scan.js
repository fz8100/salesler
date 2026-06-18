const fs = require('fs');
const path = require('path');

const rootDir = 'c:/Saas/Salesler/salesler';
const backendDir = path.join(rootDir, 'backend', 'src');
const frontendDir = path.join(rootDir, 'frontend', 'src');

const report = {
  missingFiles: [],
  todos: [],
  mocks: [],
  emptyFunctions: [],
  notImplemented: []
};

function scanDir(dir) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      if (file !== 'node_modules' && file !== '.next') {
        scanDir(fullPath);
      }
    } else if (file.endsWith('.ts') || file.endsWith('.tsx')) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n');
      
      lines.forEach((line, index) => {
        const lowerLine = line.toLowerCase();
        if (lowerLine.includes('todo')) {
          report.todos.push({ file: fullPath.replace(rootDir, ''), line: index + 1, content: line.trim() });
        }
        if (lowerLine.includes('mock') || lowerLine.includes('dummy')) {
          report.mocks.push({ file: fullPath.replace(rootDir, ''), line: index + 1, content: line.trim() });
        }
        if (lowerLine.includes('not implemented') || lowerLine.includes('throw new error("not implemented")')) {
          report.notImplemented.push({ file: fullPath.replace(rootDir, ''), line: index + 1, content: line.trim() });
        }
      });
    }
  }
}

scanDir(backendDir);
scanDir(frontendDir);

fs.writeFileSync(path.join(rootDir, 'scan_report.json'), JSON.stringify(report, null, 2));
console.log('Scan complete.');
