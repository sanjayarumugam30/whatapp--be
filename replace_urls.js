const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '../frontend/src');

function replaceInFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf-8');
  let modified = false;

  // Replace single quote strings
  if (content.includes("'http://localhost:5000")) {
    content = content.replace(/'http:\/\/localhost:5000(.*?)'/g, "`\${import.meta.env.VITE_API_URL || 'http://localhost:5000'}$1`");
    modified = true;
  }

  // Replace backtick strings (template literals)
  if (content.includes("`http://localhost:5000")) {
    content = content.replace(/`http:\/\/localhost:5000(.*?)`/g, "`\${import.meta.env.VITE_API_URL || 'http://localhost:5000'}$1`");
    modified = true;
  }

  if (modified) {
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log(`Updated URLs in ${filePath}`);
  }
}

function walkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      walkDir(fullPath);
    } else if (fullPath.endsWith('.jsx') || fullPath.endsWith('.js')) {
      replaceInFile(fullPath);
    }
  }
}

walkDir(srcDir);
console.log("URL replacement complete! Ready for Render.");
