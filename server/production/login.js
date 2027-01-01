const form = document.querySelector('form')
const field = document.querySelector('#key')
const error = document.querySelector('[role=alert]')
form.addEventListener('submit', async event => {
  event.preventDefault()
  form.querySelector('button').disabled = true
  error.textContent = ''
  try {
    const response = await fetch('/api/login', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({key:field.value.trim()})
    })
    if (response.ok) return location.replace('/')
    error.textContent = response.status === 429 ? 'Too many attempts. Try again in a minute.'
      : response.status === 401 ? 'Check your key and try again.' : 'Sign-in is unavailable.'
  } catch {
    error.textContent = 'Could not connect to the studio.'
  } finally {
    field.value = ''
    form.querySelector('button').disabled = false
  }
})
