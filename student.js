function activeConnection() {
  return ['pending', 'accepted'].includes(state.connection?.status)
}

function mentorLabel() {
  if (!state.connection) return mentors[state.mentor].name + ' (practice)'
  return state.connection.status === 'accepted' ? state.connection.mentor : 'Independent practice'
}

function useConnection(thread) {
  state.mentor = 'live'
  state.topic = thread.topic
  state.skill = thread.skill
  state.connection = {id:thread.id, mentor:thread.mentor, status:thread.status}
  if (thread.availability === -1) {
    state.connection.classroomId = mentors.find(person => person.name === thread.mentor)?.id
  }
  save()
}

async function chooseClassroom(id) {
  const practice = main.querySelector('#practice')
  if (state.sample || practice.classList.contains('offline')) {
    pick(id)
    return
  }
  const buttons = practice.querySelectorAll('button')
  const errorBox = practice.querySelector('[role=alert]')
  errorBox.textContent = ''
  buttons.forEach(button => button.disabled = true)
  try {
    const name = practice.querySelector('input').value.trim() || 'Classroom student'
    const note = 'I chose you as my mentor for ' + topics[topic][0] + '. Can we practise ' + skill.toLowerCase() + ' together?'
    const thread = await connect('request', {name, note, topic, skill, classroom:{id, key:classroomKey(id)}})
    if (!practice.isConnected) return
    useConnection(thread)
    navigate(planScreen(), undefined, true)
  } catch (error) {
    errorBox.textContent = error.message
  } finally {
    buttons.forEach(button => button.disabled = false)
  }
}

function shareClassroom(id) {
  const dialog = panel('Invite a classmate')
  const body = dialog.querySelector('.panel-body')
  body.innerHTML = `<p></p><label>Private classroom link<input readonly></label>
    <button class="primary">Copy mentor link</button><small role="status"></small>`
  displayText(body, 'p', 'Anyone with this link can open ' + mentors[id].name +
    '’s classroom inbox for this session. Share it only with your partner.')
  const link = body.querySelector('input')
  link.value = new URL('mentor.html?as=' + id + '#' + classroomKey(id), location.href).href
  body.querySelector('button').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.value)
      displayText(body, 'small', 'Link copied.')
    } catch {
      link.select()
      displayText(body, 'small', 'Copy the selected link to share it.')
    }
  }
}

function requestMentor(mentor) {
  const dialog = panel('Request a conversation')
  const body = dialog.querySelector('.panel-body')
  body.innerHTML = `<form>
    <strong></strong>
    <label>Your display name<input name="name" required maxlength="40" placeholder="First name or nickname"></label>
    <label>What would you like to practise?<textarea required name="note" maxlength="400"></textarea></label>
    <small>Only your display name, selected skill and message go to the mentor. Keep contact details private.</small>
    <button class="primary">Send request</button><p role="alert"></p>
  </form>`
  const form = body.querySelector('form')
  displayText(body, 'strong', mentor.name + ' · ' + skill)
  form.elements.note.value = 'Hi! I’d like help with ' + skill.toLowerCase() + '. Could we arrange a 15-minute chat this week?'
  form.elements.namedItem('name').focus()
  form.onsubmit = async event => {
    event.preventDefault()
    const submit = form.querySelector('button')
    if (submit.disabled) return
    submit.disabled = true
    dialog.querySelector('.close').disabled = true
    dialog.oncancel = event => event.preventDefault()
    try {
      const data = Object.fromEntries(new FormData(form))
      const thread = await connect('request', {...data, topic, skill, mentorId:mentor.id})
      if (!dialog.open) return
      useConnection(thread)
      dialog.close()
      navigate(planScreen(), undefined, true)
    } catch (error) {
      displayText(form, '[role=alert]', error.message)
    } finally {
      submit.disabled = false
      dialog.querySelector('.close').disabled = false
      dialog.oncancel = null
    }
  }
}

function renderDirectory(directory, profiles) {
  const matches = profiles.filter(profile => profile.topic === topic)
    .sort((a, b) => Number(b.skill === skill) - Number(a.skill === skill))
  directory.innerHTML = '<h2>Available mentors</h2><div class="matches"></div>'
  const list = directory.querySelector('.matches')
  if (!matches.length) {
    directory.innerHTML = `<p>For a volunteer profile, <a href="mentor.html?as=volunteer" target="_blank" rel="noopener">register as a mentor ↗</a>.</p>`
    return
  }
  for (const profile of matches) {
    const card = document.createElement('article')
    card.innerHTML = '<small></small><h2></h2><p></p>'
    displayText(card, 'small', profile.skill + (profile.skill === skill ? ' · Skill match' : ' · Topic match'))
    displayText(card, 'h2', profile.name)
    displayText(card, 'p', profile.intro)
    card.append(actionButton('Request session', () => requestMentor(profile), true))
    list.append(card)
  }
}

function loadDirectory() {
  const directory = main.querySelector('#directory')
  const practice = main.querySelector('#practice')
  const help = practice.querySelector('#classroom-help')
  const onlineHelp = help.textContent
  practice.hidden = activeConnection()
  if (activeConnection()) {
    directory.textContent = 'Close your current request or conversation before switching mentors.'
    showConnection(directory)
    return
  }
  watchView(directory, async () => {
    const profiles = await connect('mentors')
    const current = localStorage.getItem(accessKey) ? await connect('current', {}) : {}
    return {profiles, current}
  }, ({profiles, current}) => {
    practice.classList.remove('offline')
    help.textContent = onlineHelp
    if (current.id) {
      useConnection(current)
      navigate(planScreen(), undefined, true)
      return
    }
    renderDirectory(directory, profiles)
  }, () => {
    practice.classList.add('offline')
    help.textContent = 'Offline practice saves your choice in this browser. Requests need a connection to the server.'
    directory.innerHTML = `<article class="connect-banner"><div><h3>Live directory offline</h3>
      <p>Run <code>node server.js</code> and open <a href="http://127.0.0.1:3000/">MentorLink locally</a> for requests and chat.
      You can also invite someone you know by email.</p></div><a class="portal-link">Draft invitation ↗</a></article>`
    const message = 'Hi! Could you help me practise ' + skill.toLowerCase() + '? Are you free for a 15-minute conversation this week?'
    directory.querySelector('.portal-link').href = 'mailto:?subject=Mentoring%20request&body=' + encodeURIComponent(message)
  })
}

function showConnection(before) {
  const banner = document.createElement('article')
  banner.className = 'connect-banner'
  before.before(banner)
  const find = actionButton('Connect with a mentor', () => navigate('mentors'), true)
  if (!state.connection) {
    banner.innerHTML = `<div><h2>Talk to a mentor</h2><p>Request a conversation with a volunteer about your skill.</p></div>`
    banner.append(find)
    return
  }
  const {id} = state.connection
  banner.innerHTML = '<p role="status">Checking your request…</p>'
  const refresh = watchView(banner, () => connect('thread', {id, preview:true}), thread => {
    if (thread.status !== state.connection.status) {
      state.connection.status = thread.status
      const saved = readData(false)
      if (saved.connection?.id === id) {
        if (!activeConnection() && saved.connection.status !== thread.status) forgetClassroom(saved.connection)
        saved.connection.status = thread.status
        save(saved)
      }
    }
    if (!activeConnection() && before.id === 'directory') {
      banner.remove()
      findMentors()
      return
    }
    banner.innerHTML = '<div><h2></h2><p></p></div>'
    const label = {pending:'Request sent', accepted:'Connected', declined:'Request declined', closed:'Connection ended'}
    displayText(banner, 'h2', label[thread.status] + ' · ' + thread.mentor)
    if (!activeConnection()) {
      displayText(banner, 'p', 'You can choose another mentor for this skill.')
      banner.append(find)
      return
    }
    const latest = thread.messages.at(-1)
    let detail = 'Waiting for a reply. You can work on your goal in the meantime.'
    if (thread.status === 'accepted') {
      detail = latest ? (latest.sender === 'student' ? 'You: ' : 'Latest message: ') +
        (latest.body || 'Document · ' + latest.filename) :
        'Say hello and agree on a time to practise together.'
    }
    displayText(banner, 'p', detail)
    const classroomId = state.connection.classroomId
    if (classroomId !== undefined) {
      const invite = actionButton('Invite a classmate', () => shareClassroom(classroomId))
      invite.className = 'plain'
      banner.firstElementChild.append(invite)
      if (thread.status === 'pending') {
        displayText(banner, 'p', 'Open the mentor portal and choose ' + thread.mentor +
          ' in this browser, or invite a classmate on another device.')
      }
    }
    const last = state.goal?.sessions.at(-1)
    const canLog = state.goal && (!last || last.result) && before.classList.contains('grid')
    banner.append(threadActions(thread, refresh, canLog ? logAdvice : undefined))
  }, error => {
    banner.innerHTML = '<p role="status"></p>'
    displayText(banner, 'p', error.message)
    banner.append(actionButton('Retry', refresh))
  })
}

function logAdvice(message) {
  navigate('session')
  main.querySelector('form').elements.advice.value = message
}
