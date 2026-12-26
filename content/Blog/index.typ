#import "../index.typ": template, tufted
#show: template.with(
  title: "Blog",
  description: "Technical posts and personal journals",
  css: ("/Blog/index-layout.css?v=20261215-timeline",),
)

= 博客 / Blog

#html.div(class: "blog-layout", {
  html.div(class: "blog-posts", {
    heading(level: 2)[Posts]
    html.div(id: "blog-posts")
  })
  html.aside(class: "blog-journals", {
    heading(level: 2)[Journal]
    heading(level: 3)[2026]
    html.div(id: "blog-journals")
  })
})
