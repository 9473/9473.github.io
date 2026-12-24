#import "../../config.typ": template
#show: template.with(
  title: "Gallery · Zhiyan",
  website-url: "https://9473.github.io",
  author: "Zhiyan",
  description: "摄影作品",
  css: ("/Gallery/gallery.css",),
)

// Put each photograph in photos/ and add its file and caption once.
// With no entries the silver ring still animates on its own.
#let photos = (
  ("20261105.jpg", "树影与白墙"),
)

#html.elem("div", attrs: (id: "stage", role: "region", "aria-label": "银环画廊"), {
  html.div(id: "photos", {
    for (file, caption) in photos {
      html.a(href: "photos/" + file, caption)
    }
  })
})
#html.script(type: "module", src: "/Gallery/gallery.js")
