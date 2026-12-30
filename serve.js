// Optional loopback entry point for browsers that restrict file URLs.
const http = require('node:http')
const fs = require('node:fs')
const files = new Map([
  ['/index.html','text/html'], ['/style.css','text/css'],
  ['/engine.js','text/javascript'], ['/app.js','text/javascript']
])
http.createServer((request,response) => {
  const path = request.url === '/' ? '/index.html' : request.url
  if (!files.has(path) || request.headers.host !== '127.0.0.1:8173') {
    response.writeHead(404).end()
    return
  }
  response.writeHead(200, {'Content-Type': files.get(path) + '; charset=utf-8'})
  response.end(fs.readFileSync(__dirname + path))
}).listen(8173,'127.0.0.1', () => console.log('http://127.0.0.1:8173/'))
