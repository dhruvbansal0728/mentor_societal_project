// Mentor and student access keys are separate so both roles can be tried in two tabs.
const mentorPortal = document.body.id === 'mentor-portal'
const role = mentorPortal ? 'mentor' : 'student'
const accessKey = 'mentorlink-access-' + role
const selectedProfile = mentorPortal ? new URLSearchParams(location.search).get('as') : null
const classroomMentor = mentors.find(person => String(person.id) === selectedProfile)

function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')
}

function browserKey(name) {
  let key = localStorage.getItem(name)
  if (!key) {
    key = randomKey()
    localStorage.setItem(name, key)
  }
  return key
}

function classroomKey(id) {
  return browserKey('mentorlink-classroom-' + id)
}

function forgetClassroom(connection) {
  if (connection?.classroomId !== undefined) {
    localStorage.removeItem('mentorlink-classroom-' + connection.classroomId)
  }
}

// An invitation grants just this tab access to one classroom role.
function authorization() {
  if (!classroomMentor) return 'Bearer ' + browserKey(accessKey)
  const invitation = location.hash.slice(1)
  const key = /^[a-f0-9]{64}$/.test(invitation) ? invitation : classroomKey(classroomMentor.id)
  return 'Classroom ' + classroomMentor.id + '.' + key
}

async function connect(action, data) {
  const transfer = action === 'download' || data?.attachment
  const options = {signal:AbortSignal.timeout(transfer ? 60000 : 9000)}
  if (data) {
    try {
      options.method = 'POST'
      options.headers = {'Content-Type':'application/json', Authorization:authorization()}
      options.body = JSON.stringify(data)
    } catch {
      throw new Error('Enable browser storage to use mentor requests.')
    }
  }
  let response, result
  try {
    response = await fetch('api/' + action, options)
    if (action === 'download' && response.ok && response.headers.get('content-type') === 'application/octet-stream') {
      return await response.blob()
    }
    result = await response.json()
  } catch {
    if (response?.status === 413) throw new Error('Choose a document up to 3 MB.')
    throw new Error('Cannot reach MentorLink. Check your connection and try again.')
  }
  if (!response.ok) throw new Error(result.error)
  return result
}

// Poll only while the view that started the subscription is still open.
function watchView(element, read, render, onError) {
  let revision = 0
  let timer
  let previous
  async function refresh() {
    clearTimeout(timer)
    if (!element.isConnected) return
    const request = ++revision
    try {
      const data = await read()
      if (request !== revision || !element.isConnected) return
      const snapshot = JSON.stringify(data)
      if (snapshot !== previous) render(data)
      previous = snapshot
    } catch (error) {
      if (request !== revision || !element.isConnected) return
      previous = undefined
      onError(error)
    }
    if (request === revision && element.isConnected) timer = setTimeout(refresh, 3000)
  }
  refresh()
  return refresh
}

function displayText(parent, selector, text) {
  parent.querySelector(selector).textContent = text
}

function actionButton(label, handler, primary = false) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  if (primary) button.className = 'primary'
  button.onclick = async () => {
    button.disabled = true
    try {
      await handler()
    } catch (error) {
      alert(error.message)
    } finally {
      button.disabled = false
    }
  }
  return button
}

function panel(title) {
  const dialog = document.createElement('dialog')
  dialog.className = 'connection-panel'
  dialog.setAttribute('aria-labelledby', 'connection-title')
  dialog.innerHTML = `<button class="close" aria-label="Close">×</button>
    <h2 id="connection-title"></h2><div class="panel-body"></div>`
  displayText(dialog, 'h2', title)
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}

function documentSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function encodeDocument(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({name:file.name, content:reader.result.split(',')[1]})
    reader.onerror = () => reject(new Error('Cannot read this document. Choose it again.'))
    reader.readAsDataURL(file)
  })
}

function downloadButton(threadId, message) {
  const button = actionButton('', async () => {
    const file = await connect('download', {id:threadId, message:message.id})
    if (file.size !== message.bytes) throw new Error('Download incomplete. Please try again.')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = message.filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  })
  button.className = 'document-download'
  button.innerHTML = '<strong></strong><small></small>'
  displayText(button, 'strong', message.filename)
  displayText(button, 'small', 'Download ↓ · ' + documentSize(message.bytes))
  return button
}

function openChat(thread, refresh, logAdvice) {
  const other = mentorPortal ? thread.student : thread.mentor
  const dialog = panel(other)
  const body = dialog.querySelector('.panel-body')
  body.innerHTML = `<div class="request-note"><strong></strong><p></p></div>
    <div class="messages" role="log" aria-label="Conversation"></div>
    <p role="status"></p>
    <form class="compose">
      ${mentorPortal ? `<div class="attach">
        <input type="file" accept=".pdf,.doc,.docx,.txt" aria-label="Document" hidden>
        <button type="button" class="plain">+ Attach document</button>
        <small>PDF, DOC, DOCX or TXT · Up to 3 MB</small>
      </div>` : ''}
      <div class="compose-row"><textarea aria-label="Message" required maxlength="1000" rows="2"
        placeholder="Write a message…"></textarea><button class="primary">Send</button></div>
      <p role="alert"></p>
    </form>
    <small>Keep personal details private. Messages and files are stored on the project server.</small>`
  displayText(body, 'strong', thread.skill + ' · ' + thread.student + '’s request')
  displayText(body, '.request-note p', thread.note)
  const log = body.querySelector('.messages')
  const form = body.querySelector('form')
  const input = form.querySelector('textarea')
  const status = body.querySelector('[role=status]')
  let lastId = 0
  const reload = watchView(body, () => connect('thread', {id:thread.id, after:lastId}), data => {
    if (data.status !== 'accepted') {
      dialog.close()
      refresh()
      return
    }
    status.textContent = ''
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40
    for (const message of data.messages) {
      if (message.id <= lastId) continue
      const bubble = document.createElement('div')
      const mine = message.sender === role
      bubble.className = mine ? 'bubble mine' : 'bubble'
      bubble.innerHTML = '<small></small><p></p>'
      const time = new Date(message.sent).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})
      displayText(bubble, 'small', (mine ? 'You' : other) + ' · ' + time)
      displayText(bubble, 'p', message.body)
      if (message.filename) bubble.append(downloadButton(thread.id, message))
      if (!mine && logAdvice && message.body) {
        const logButton = actionButton('Log this advice', () => {
          dialog.close()
          logAdvice(message.body)
        })
        logButton.className = 'plain'
        bubble.append(logButton)
      }
      log.append(bubble)
      lastId = message.id
      if (mine || atEnd) log.scrollTop = log.scrollHeight
    }
    if (!lastId) status.textContent = 'Start with a question or suggest a time to meet.'
  }, error => status.textContent = error.message)
  setupComposer(form, thread.id, reload)
  input.focus()
}

function setupComposer(form, threadId, reload) {
  const input = form.querySelector('textarea')
  const send = form.querySelector('.primary')
  const picker = form.querySelector('input[type=file]')
  const attach = form.querySelector('.attach button')
  const feedback = form.querySelector('[role=alert]')
  let nonce = randomKey()
  function draftChanged() {
    feedback.textContent = ''
    input.required = !picker?.files.length
    input.setCustomValidity(input.required && !input.value.trim() ? 'Write a message.' : '')
    nonce = randomKey()
  }
  input.oninput = draftChanged
  if (picker) {
    const details = form.querySelector('.attach small')
    const hint = details.textContent
    function selectDocument() {
      const file = picker.files[0]
      let error = ''
      if (file && !/\.(pdf|docx?|txt)$/i.test(file.name)) error = 'Choose a PDF, DOC, DOCX or TXT file.'
      else if (file && !file.size) error = 'This document is empty.'
      else if (file && file.size > 3 * 1024 * 1024) error = 'Choose a document up to 3 MB.'
      else if (file && file.name.length > 180) error = 'Shorten the file name to 180 characters or fewer.'
      if (error) picker.value = ''
      const chosen = picker.files[0]
      attach.textContent = chosen ? 'Remove document' : '+ Attach document'
      details.textContent = chosen ? chosen.name + ' · ' + documentSize(chosen.size) : hint
      input.placeholder = chosen ? 'Add a message (optional)' : 'Write a message…'
      draftChanged()
      feedback.textContent = error
    }
    picker.onchange = selectDocument
    attach.onclick = () => {
      if (!picker.files.length) return picker.click()
      picker.value = ''
      selectDocument()
    }
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (send.disabled) return
    const file = picker?.files[0]
    send.disabled = true
    if (attach) attach.disabled = true
    if (file) send.textContent = 'Sending…'
    input.readOnly = true
    feedback.textContent = ''
    try {
      const message = {id:threadId, body:input.value.trim(), nonce}
      if (file) message.attachment = await encodeDocument(file)
      await connect('message', message)
      input.value = ''
      if (file) {
        picker.value = ''
        picker.dispatchEvent(new Event('change'))
      } else draftChanged()
      await reload()
    } catch (error) {
      feedback.textContent = error.message
    } finally {
      input.readOnly = false
      send.disabled = false
      send.textContent = 'Send'
      if (attach) attach.disabled = false
      input.focus()
    }
  }
}

function threadActions(thread, refresh, logAdvice) {
  const actions = document.createElement('div')
  actions.className = 'connect-actions'
  async function change(status) {
    await connect('status', {id:thread.id, status})
    refresh()
  }
  if (mentorPortal && thread.status === 'pending') {
    actions.append(actionButton('Accept', () => change('accepted'), true),
      actionButton('Decline', () => change('declined')))
  } else {
    if (thread.status === 'accepted') actions.append(actionButton('Open chat', () => openChat(thread, refresh, logAdvice), true))
    const label = thread.status === 'accepted' ? 'End connection' : 'Cancel request'
    actions.append(actionButton(label, () => {
      if (confirm(label + '? This will close access for both people.')) return change('closed')
    }))
  }
  return actions
}
