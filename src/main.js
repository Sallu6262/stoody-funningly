import './style.css'
import { Game } from './game/Game.js'
import { Adventure } from './game/Adventure.js'

try {
  const game = new Game(document.querySelector('#game-canvas'))
  game.adventure = new Adventure(game)
  if (import.meta.env.VITE_BROWSER_TEST === '1' && location.hostname === '127.0.0.1') window.fixture = game
} catch (err) {
  document.querySelector('#mode').textContent = 'Unable to start 3D graphics. Reload or try another browser.'
  document.querySelector('#start').disabled = true
  console.error(err)
}
