/** Plain JavaScript, so Node can render it on the server without a build. */
export const ssrTree = ({ createElement: h }, { RevealRow }) =>
  h(
    RevealRow,
    {
      left: h('button', { type: 'button' }, 'Pin'),
      right: h('button', { type: 'button' }, 'Delete'),
    },
    h('button', { type: 'button', className: 'content' }, 'Message'),
  )
