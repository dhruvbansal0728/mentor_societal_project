const signup = document.querySelector('form')
const inbox = document.querySelector('#inbox')
const notice = document.querySelector('#portal-status')
const fields = signup.elements
let editing = false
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

function renderInbox({mentor, requests}) {
  notice.textContent = ''
  signup.hidden = !!mentor && !editing
  inbox.hidden = !mentor || editing
  if (!mentor) return
  displayText(inbox, 'h2', mentor.name)
  displayText(inbox, 'p', mentor.skill + (mentor.available ? ' · Accepting requests' : ' · Profile hidden'))
  const toggle = actionButton(mentor.available ? 'Pause requests' : 'Show profile', async () => {
    await connect('availability', {available:!mentor.available})
    refreshInbox()
  })
  inbox.querySelector('.connect-actions').replaceChildren(toggle)
  const list = inbox.querySelector('.matches')
  list.replaceChildren()
  if (!requests.length) {
    inbox.querySelector('.connect-actions').append(actionButton('Edit profile', () => editProfile(mentor)))
    list.innerHTML = '<article><h3>No requests yet</h3><p></p></article>'
    displayText(list, 'p', 'Students can find you under ' + topics[mentor.topic][0] + ' → ' + mentor.skill +
      ' while your profile is visible. This page updates automatically.')
  }
  for (const thread of requests) {
    const card = document.createElement('article')
    card.innerHTML = '<small></small><h2></h2><p></p>'
    displayText(card, 'small', thread.skill + (thread.status === 'accepted' ? ' · Connected' : ' · New request'))
    displayText(card, 'h2', thread.student)
    displayText(card, 'p', thread.body ? (thread.sender === 'mentor' ? 'You: ' : 'Latest message: ') + thread.body : thread.note)
    card.append(threadActions(thread, refreshInbox))
    list.append(card)
  }
}

const refreshInbox = watchView(inbox, () => connect('inbox', {}), renderInbox, error => {
  notice.textContent = error.message + ' Start it with “node server.js” and open http://127.0.0.1:3000/mentor.html.'
})
