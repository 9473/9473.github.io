#import "../../config.typ": template
#show: template.with(
  title: "Research · Zhiyan Wang",
  lang: "en",
)
#import "@preview/citegeist:0.2.0": load-bibliography

= Zhiyan Wang

#html.p(class: "cv-subtitle")[
  Ph.D. Student in Computational Condensed Matter Physics · Fudan & Westlake University
]

#html.div(class: "cv-links", [
  #link("mailto:wangzhiyan@westlake.edu.cn")[wangzhiyan\@westlake.edu.cn]
  #html.span[·]
  #link("https://github.com/9473")[GitHub]
])

== Selected Research

#v(0.8em)
#html.div(class: "research-cards", {
  html.a(
    href: "https://doi.org/10.1038/s41467-025-67324-0",
    class: "research-card",
    target: "_blank",
    rel: ("noopener", "noreferrer"),
    [
    #html.span(class: "research-eyebrow")[Method]
    #html.strong[BRA Method for General Measurement in QMC]
    #html.p[
      A bipartite reweight-annealing framework casting off-diagonal observables as partition-function ratios, extending general measurements across sign-problem-free QMC algorithms without model-specific worm updates.
    ]
    #image("imgs/fig_keyn.png", width: 100%)
    ],
  )

  html.a(
    href: "https://arxiv.org/abs/2603.10948",
    class: "research-card",
    target: "_blank",
    rel: ("noopener", "noreferrer"),
    [
    #html.span(class: "research-eyebrow")[Framework]
    #html.strong[Generalized Reduced Density Matrix (GRDM)]
    #html.p[
      A unified QMC framework that embeds imaginary-time evolution directly into the reduced density matrix, enabling scalable access to both dynamical off-diagonal correlators and entanglement observables.
    ]
    #image("imgs/GRDM.svg", width: 100%)
    ],
  )
})

== Publications
#v(0.6em)

#{
  let bib = load-bibliography(read("papers.bib"))
  let items = bib.values()

  let month-num(month) = {
    let m = if type(month) == str { month } else { "13" }
    if m == "jan" or m == "Jan" or m == "1" { 1 } else if m == "feb" or m == "Feb" or m == "2" { 2 }
    else if m == "mar" or m == "Mar" or m == "3" { 3 } else if m == "apr" or m == "Apr" or m == "4" { 4 }
    else if m == "may" or m == "May" or m == "5" { 5 } else if m == "jun" or m == "Jun" or m == "6" { 6 }
    else if m == "jul" or m == "Jul" or m == "7" { 7 } else if m == "aug" or m == "Aug" or m == "8" { 8 }
    else if m == "sep" or m == "Sep" or m == "9" { 9 } else if m == "oct" or m == "Oct" or m == "10" { 10 }
    else if m == "nov" or m == "Nov" or m == "11" { 11 } else if m == "dec" or m == "Dec" or m == "12" { 12 }
    else { 13 }
  }

  let full-journal-name(journal) = {
    let names = (
      "Nat. Commun.": "Nature Communications",
      "Phys. Rev. B": "Physical Review B",
      "Chin. Phys. Lett.": "Chinese Physics Letters",
    )

    names.at(journal, default: journal)
  }

  let topic-tag(title) = {
    if "Generalized Reduced-Density-Matrix" in title { "Framework" }
    else if "Addressing general measurements" in title or "Bipartite reweight-annealing" in title { "Method" }
    else if "Boundary renormalization" in title or "Quantum Criticality" in title { "Criticality" }
    else { "Entanglement" }
  }

  let sorted = items.sorted(by: (a, b) => {
    let ya = int(a.fields.at("year", default: "0"))
    let yb = int(b.fields.at("year", default: "0"))
    if ya > yb { true } else if ya < yb { false } else {
      let ma = month-num(a.fields.at("month", default: "13"))
      let mb = month-num(b.fields.at("month", default: "13"))
      ma >= mb
    }
  })

  let count = sorted.len()
  for (index, item) in sorted.enumerate() {
    let data = item.fields
    let authors = data.author.split(" and ").map(s => s.trim())

    let bolded = authors.map(a => {
      if "Zhiyan Wang" in a { html.span(class: "publication-me")[#a] } else { a }
    }).join(", ")

    let is-arxiv = data.journal == "arXiv preprint"
    let id-label = if is-arxiv { "arXiv: " } else { "DOI: " }
    let tag = topic-tag(data.title)

    html.div(class: "publication-item", [
      #html.span(class: "publication-index")[#(count - index).]
      #html.span(class: "publication-body")[
        #bolded,
        “#data.title,”
        #html.span(class: "publication-journal")[#full-journal-name(data.journal)],
        #data.year.
        #html.span(class: "publication-doi")[
          #id-label#link(data.url)[#data.doi]
          #html.span(class: "publication-tag")[#tag]
        ]
      ]
    ])
  }
}

== Research Overview

My work develops numerical ways of asking what is otherwise hard to ask in strongly interacting quantum many-body systems, particularly in two dimensions. I am interested not only in simulating lattice models, but in expanding what can be measured, compared, and interpreted in Quantum Monte Carlo (QMC). Around this theme, my research follows three connected lines: general off-diagonal measurements, reduced density matrices, and entanglement probes of quantum criticality.

=== Bipartite reweight-annealing and general measurements in QMC

A recurring difficulty in QMC is that sampling partition functions gives much more natural access to diagonal observables than to off-diagonal or nonlocal ones. My work on bipartite reweight-annealing (BRA), and subsequently on general measurements, grew out of this asymmetry: instead of taking the accessible observables as fixed, I treat measurement itself as part of the physics problem and aim to enlarge the measurable space of QMC.

As one of the contributors, I helped drive our group's development of the bipartite reweight-annealing algorithm for large-scale computation of quantum entanglement entropy in QMC (#link("https://www.nature.com/articles/s41467-025-61084-7")[Wang et al., _Nature Communications_ 2025]). Inspired by that reweight-annealing strategy, we developed a general-measurement framework (#link("https://doi.org/10.1038/s41467-025-67324-0")[Wang et al., _Nature Communications_ 2026]) built on a simple observation: any expectation value can be cast as a ratio of two partition functions—numerator and denominator—and is therefore naturally amenable to reweight-annealing. While worm and directed-loop algorithms have long been effective for off-diagonal correlators, they typically require model- and observable-specific update schemes that can be nontrivial to generalize across Hamiltonians. Our framework offers a more uniform route, broadly applicable across sign-problem-free QMC algorithms (such as SSE and DQMC) and lattice models, to access complex off-diagonal observables.

At the same time, as an engineering route, BRA still requires locating a reliable reference point, designing an efficient annealing path, and carefully controlling error accumulation and computational cost. In practice, these requirements can make large-scale off-diagonal measurements heavy or cumbersome for QMC practitioners.

=== Reduced density matrices as a language of many-body information

Motivated by those practical limits, we stepped back to the central object of quantum measurement: the density matrix. The density matrix encodes the complete static statistical information of a quantum state, while the physical insight we extract depends on how we construct and postprocess it. Tracing out the irrelevant environment yields the reduced density matrix (RDM), which brings a qualitative computational leap by avoiding the exponential cost of representing the full density matrix.

Our generalized reduced-density-matrix QMC (#link("https://arxiv.org/abs/2603.10948")[Wang et al., arXiv 2026]) asks whether reduced density matrices, imaginary-time dynamics, entanglement, and correlation observables can be handled within a single computational framework. Building on prior RDM studies of equal-time correlations and multipartite entanglement, we embed imaginary-time evolution directly into the RDM. This retains polynomial scaling with system size while giving direct access to off-diagonal imaginary-time observables.

In our single-point imaginary-time benchmarks on off-diagonal correlators, GRDM-QMC reduces wall time per bin by roughly 89%–94% while shrinking statistical error bars by 89%–93% compared with BRA under the same simulation protocol. Even so, the two approaches remain complementary: BRA retains a clear advantage for extended off-diagonal probes in domain-wall regions—such as disorder operators—whereas GRDM is naturally bounded by the subsystem size defining the RDM.

=== Entanglement probes of quantum criticality and boundary RG

Alongside algorithm development, I apply these entanglement and measurement tools to universal features of (2+1)-dimensional quantum critical points. This includes tracking boundary renormalization group flows of entanglement entropy (#link("https://link.aps.org/doi/10.1103/yv52-wm2s")[Wang et al., _Physical Review B_ 2026]), diagnosing underlying symmetry breaking from universal entanglement scaling (#link("https://doi.org/10.1088/0256-307X/42/11/110712")[Wang et al., _Chinese Physics Letters_ 2025]), and probing mixed-state entanglement via Rényi negativity (#link("https://link.aps.org/doi/10.1103/PhysRevB.111.L241108")[Ding et al., _Physical Review B_ 2025]).

#html.div(class: "cv-collab", [
  #strong[Collaborations:] I welcome collaborations on applying QMC, BRA, and GRDM methods to strongly correlated lattice models, (2+1)D quantum criticality and BCFT, entanglement spectra, and off-diagonal or imaginary-time observables. Feel free to reach out via #link("mailto:wangzhiyan@westlake.edu.cn")[email].
])
