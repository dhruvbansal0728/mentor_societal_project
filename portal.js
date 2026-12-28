const signup = document.querySelector('form')
const inbox = document.querySelector('#inbox')
const notice = document.querySelector('#portal-status')
const fields = signup.elements
const picker = document.querySelector('#picker')
const heading = document.querySelector('h1')
let refreshInbox
let editing = false

function personCard(name, detail, destination, pending) {
  const card = document.createElement(destination ? 'a' : 'div')
  card.className = 'person'
  if (destination) card.href = destination
  card.innerHTML = `<span class="avatar" aria-hidden="true"></span>
    <span><strong></strong><small></small></span>`
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join('')
  displayText(card, '.avatar', initials.toUpperCase())
  displayText(card, 'strong', name)
  displayText(card, 'small', detail)
  if (destination) {
    const marker = document.createElement('span')
    marker.textContent = pending ? pending + ' new' : '→'
    marker.className = pending ? 'pending-count' : 'open-arrow'
    card.append(marker)
  }
  return card
}

function renderPicker({profiles, mine, pending, classroom}) {
  notice.textContent = ''
  const registered = picker.querySelector('#registered')
  registered.hidden = profiles.length === 0
  picker.querySelector('#join').hidden = !!mine
  registered.querySelector('.people').replaceChildren(...profiles.map(profile => {
    const own = profile.id === mine
    return personCard(profile.name, own ? profile.skill : 'Open in the browser used to register',
      own ? 'mentor.html?as=volunteer' : null, own ? pending : 0)
  }))
  picker.querySelector('#classroom').replaceChildren(...mentors.map(person =>
    personCard(person.name, person.skills.join(' · '), 'mentor.html?as=' + person.id, classroom[person.id])))
}
topics.forEach(([label], index) => fields.topic.add(new Option(label, index)))
fields.topic.onchange = () => {
  fields.skill.replaceChildren(...topics[fields.topic.value].slice(1).map(skill => new Option(skill, skill)))
}
fields.topic.onchange()

function editProfile(mentor) {
  editing = true
  fields.namedItem('name').value = mentor.name
  fields.topic.value = mentor.topic
  fields.topic.onchange()
  fields.skill.value = mentor.skill
  fields.intro.value = mentor.intro
  signup.querySelector('button').textContent = 'Save profile'
  signup.hidden = false
  inbox.hidden = true
  const cancel = actionButton('Cancel', () => {
    editing = false
    signup.hidden = true
    inbox.hidden = false
    cancel.remove()
  })
  signup.append(cancel)
}

signup.onsubmit = async event => {
  event.preventDefault()
  const submit = signup.querySelector('button')
  submit.disabled = true
  try {
    const data = Object.fromEntries(new FormData(signup))
    await connect(editing ? 'edit' : 'register', {...data, topic:Number(data.topic)})
    editing = false
    signup.querySelector('button[type=button]')?.remove()
    displayText(signup, '[role=alert]', '')
    signup.hidden = true
    inbox.hidden = false
    await refreshInbox()
  } catch (error) {
    displayText(signup, '[role=alert]', error.message)
  } finally {
    submit.disabled = false
  }
}

function renderInbox({mentor, requests = []}) {
  notice.textContent = ''
  const person = classroomMentor || mentor
  heading.textContent = person ? 'Mentor portal' : 'Join as a mentor'
  signup.hidden = !!person && !editing
  inbox.hidden = !person || editing
  if (!person) return
  displayText(inbox, 'h2', person.name)
  const controls = inbox.querySelector('.connect-actions')
  if (classroomMentor) {
    displayText(inbox, 'p', 'Classroom mentor · ' + person.skills.join(' · '))
  } else {
    displayText(inbox, 'p', mentor.skill + (mentor.available ? ' · Accepting requests' : ' · Profile hidden'))
    const toggle = actionButton(mentor.available ? 'Pause requests' : 'Show profile', async () => {
      await connect('availability', {available:!mentor.available})
      refreshInbox()
    })
    controls.replaceChildren(toggle)
    if (!requests.length) controls.append(actionButton('Edit profile', () => editProfile(mentor)))
  }
  const pending = requests.filter(thread => thread.status === 'pending').length
  const count = pending ? pending + ' new request' + (pending === 1 ? '' : 's') : 'Student requests'
  displayText(inbox, 'h2[aria-live]', count)
  document.title = (pending ? '(' + pending + ') ' : '') + person.name + ' · MentorLink'
  const list = inbox.querySelector('.matches')
  list.replaceChildren()
  if (!requests.length) {
    list.innerHTML = '<article><h3>No requests yet</h3><p></p></article>'
    displayText(list, 'p', classroomMentor
      ? 'Choose ' + person.name + ' in the student view in this browser, or open the classroom link shared by your student.'
      : 'Students can find you under ' + topics[mentor.topic][0] + ' → ' + mentor.skill +
      ' while your profile is visible. This page updates automatically.')
  }
  const ordered = requests.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))
  for (const thread of ordered) {
    const card = document.createElement('article')
    card.innerHTML = '<small></small><h2></h2><p></p>'
    displayText(card, 'small', thread.skill + (thread.status === 'accepted' ? ' · Connected' : ' · New request'))
    displayText(card, 'h2', thread.student)
    displayText(card, 'p', thread.body ? (thread.sender === 'mentor' ? 'You: ' : 'Latest message: ') + thread.body : thread.note)
    card.append(threadActions(thread, refreshInbox))
    list.append(card)
  }
}

function showError(error) {
  notice.textContent = error.message
}

if (classroomMentor || selectedProfile === 'volunteer') {
  heading.textContent = 'Mentor portal'
  document.querySelector('#switch').hidden = false
  notice.textContent = 'Loading your inbox…'
  refreshInbox = watchView(inbox, () => connect('inbox', {}), renderInbox, showError)
  if (classroomMentor && !location.hash) {
    // Ending a classroom session in the student tab retires this inbox key.
    window.addEventListener('storage', event => {
      if (event.key !== 'mentorlink-classroom-' + classroomMentor.id) return
      document.querySelector('.connection-panel')?.close()
      refreshInbox()
    })
  }
} else {
  picker.hidden = false
  renderPicker({profiles:[], classroom:[]})
  watchView(picker, () => {
    const keys = mentors.map(person => localStorage.getItem('mentorlink-classroom-' + person.id))
    return connect('picker', {keys})
  }, renderPicker, showError)
}
