// Loaded only on the copy served by the account service.
;(() => {
  const original = document.querySelector('#open, #visit')
  const options = original.closest('.options')
  const comments = document.createElement('button')
  comments.id = 'comments'
  comments.type = 'button'
  setAction(comments,'comment','评论')
  comments.onclick = () => {
    if (original.hasAttribute('href'))
      location.assign('/#comments/' + encodeURIComponent(original.href))
  }
  options.append(comments)
  const home = document.querySelector('.brand')
  home.href = '/'
  document.querySelector('nav .github').remove()
})()
