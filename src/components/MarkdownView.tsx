import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { slugify } from '@/lib/slug'

type Props = { content: string }

export default function MarkdownView({ content }: Props) {
  return (
    <article className="prose prose-zinc dark:prose-invert max-w-none prose-headings:font-semibold prose-a:no-underline hover:prose-a:underline">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: props => <h1 id={slugify(String(props.children))} {...props} />,
          h2: props => <h2 id={slugify(String(props.children))} {...props} />,
          h3: props => <h3 id={slugify(String(props.children))} {...props} />,
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  )
}
