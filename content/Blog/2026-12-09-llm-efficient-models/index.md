---
title: "LLM Intro: How Do We Build More Capable Models with Limited Compute?"
date: "2026-12-09"
lang: zh
section: posts
theme: code-flow
description: "从 GPT-2 的基本模块出发，理解 Attention、MLP 与生成机制如何平衡模型能力、计算和存储。"
tags: [LLM, Transformers, Machine Learning, Notes]
---

# LLM Intro: How Do We Build More Capable Models with Limited Compute?

Ref: [YouTube](https://youtu.be/CRHeytFA65g)

## 01. GPT-2 Block

从一个基本任务开始：**给定已有文本，预测下一个 token。** Token（词元）是模型处理文本的基本单位，可以是一个词、词的一部分或标点等，并不总与一个汉字或英文单词对应。模型为可能接续的 token 给出概率，再按生成策略选出一个，接到已有文本后面，继续预测。这种逐步续写的方式叫做自回归（autoregressive）生成，也是今天主流生成式 LLM 的基础。

为什么从 GPT-2 讲起？因为今天很多（不是所有） LLM 都直接源自 GPT-2，它提供了一个清楚而最基本的参照：**用 decoder-only Transformer 处理已有文本，通过堆叠重复的计算模块（Block），预测下一个 token。** 这里的 decoder-only 可以先理解为：模型读取已有内容并向后续写，不另设一个编码器来先处理输入。许多后续模型保留了这一基本框架，但改变了模块内部的设计和训练方式。理解这个参照，我们才能判断后来的技术到底改了哪里。

GPT-2 来自 OpenAI 在 2019 年发布的技术报告 *Language Models are Unsupervised Multitask Learners*（[Radford et al., 2019](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf)）。它的重要意义在于展示：在大量文本上训练模型预测下一个 token，不仅能让模型续写文本，还能让它在不针对每项任务单独训练的情况下，通过合适的文本提示完成部分问答、翻译和摘要任务。这些能力当时仍有限，但为“用同一个语言模型承担多种任务”提供了证据。

所有，我们要考虑的第一个问题其实是：***文字怎样进入这个大的计算框架的？*** 

模型先把文本切分成 token，再把每个 token 转换成一个数值向量，即 **token embedding（嵌入）**。GPT-2 还额外为每个位置学习一个 **position embedding（位置嵌入）**，将两者相加，作为进入第一个 Block 的输入：

- `token embedding + position embedding → 输入向量`

这些输入向量包含了 token 的身份和位置信息，但还没有结合当前句子的上下文。接下来我们可能想，我们怎么处理这些 token？ 同一个词出现在不同句子里，需要联系的内容可能不同。因此，模型需要一种机制，让每个位置从已有文本中选择相关信息，**更新自己的表示**。这就是 **Attention（注意力）** 在这里的作用。因为信息来自同一个序列，这里称为 self-attention（自注意力）；为了预测后续文本，每个位置只能读取自身及之前的位置，不能偷看后面的内容，我们后面会介绍这是为什么。

理解 Attention，我们就是理解这种机制到底对 token 做了什么计算。 Attention 机制将每个位置的表示转换成三种向量，分别承担三个角色：
- **Query（Q，查询）**：当前位置要寻找什么信息？ 
- **Key（K，键）**：这个位置提供什么线索，供查询匹配？
- **Value（V，值）**：这个位置被关注时，实际传递什么信息？

可以先把这个过程理解为：**用 Q 与 K 的匹配程度决定关注多少，再按这些权重汇总 V 中的信息。** 那么，模型怎样从输入向量中得到 Q、K、V？

### How does GPT-2 compute Q, K, and V using matrices?

**我们处理什么，最终想得到什么？**

前面我们得到了每个 token 当前的数值表示。把 $n$ 个 token 的向量按行排好，就得到一个 $n\times d_{\rm model}$ 的矩阵：每行对应一个位置，每列对应一个特征维度。第一个 Block 接收词元嵌入与位置嵌入之和；后续 Block 接收前一个 Block 更新后的表示。

**1. 从输入 $X$ 得到 Q、K、V：同一份表示，三种用途**

下文用 $X$ 表示送入注意力投影的矩阵。GPT-2 会先对 Block 中的表示做 Layer Normalization，再进行这些投影；归一化的作用留到后面，这里先看信息怎样流动。

![Q、K、V 投影示意图](imgs/attention-projections.png)

图中有 11 个 token，每个位置的表示有 768 个分量，所以 $X$ 的形状是 $11\times768$。768 是图中所用 GPT-2 小模型的表示宽度。

模型把同一个 $X$ 分别乘以三个可训练的权重矩阵，得到 Q、K、V。为突出主要计算，下面省略投影中的偏置项：

$$
Q=XW^Q,\qquad K=XW^K,\qquad V=XW^V.
$$

- $Q$ 的第 $i$ 行 $q_i$：位置 $i$ 用来查询其他位置的向量。
- $K$ 的第 $j$ 行 $k_j$：位置 $j$ 用来与查询匹配的向量。
- $V$ 的第 $j$ 行 $v_j$：位置 $j$ 实际提供给其他位置的信息。

每个 token 都会生成自己的 query、key 和 value。 

**2. 用 Q 和 K 计算：当前位置应该关注谁？**

对位置 $i$，模型将它的 query 与每个位置 $j$ 的 key 做点积。一次矩阵乘法就能得到所有 i,j 之间的匹配得分 (Score)：

$$
S=QK^T,\qquad S_{ij}=q_i\cdot k_j.
$$

![Q 与 K 的注意力得分矩阵](imgs/attention-scores.png)

*这张图用 768 维向量示意点积；实际 GPT-2 会在每个 head 内分别计算，每个 head 仍会得到一张 $n\times n$ 的得分表。*

$S$ 的形状是 $n\times n$。**行表示“谁在查询”，列表示“查询谁”。** 图中 `it` 所在的行、`cat` 所在的列，记录的就是 `it` 的 query 与 `cat` 的 key 的匹配得分。得分越高，后续分配给该位置的注意力权重越大。 可以把这张表想象成 token 之间的有向连接：$S_{ij}$ 和 $S_{ji}$ 不必相同，因为“我需要你的信息”和“你需要我的信息”不是一回事。

**3. Causal Mask：为什么只能看自己和前文？**

训练时，完整文本已经摆在模型面前，但位置 $i$ 的任务是根据截至该位置的内容预测下一个 token。如果允许它读取后面的文本，就相当于提前看到了答案；真正生成时，这些未来内容并不存在。 因此，我们加入 **causal mask（因果掩码）**，允许位置 $i$ 读取所有 $j\leq i$ 的位置，屏蔽所有 $j>i$ 的位置。 
$$
M_{ij}=\begin{cases}
0, & j\leq i,\\
-\infty, & j>i.
\end{cases}
$$
把 $M$ 加到得分上后，未来位置的得分变成 $-\infty$，经过下面的 softmax 就会得到零权重。 我们拿到的相当于是一个下三角矩阵，因为另一半被遮住了。 **严格说，变成下三角矩阵的是 softmax 后的注意力权重表；加完 mask 的得分表上三角是 $-\infty$，不是零。** 对角线保留，因为一个位置可以读取自身的信息。

**4. Softmax：把匹配得分变成信息分配比例**

得分表告诉我们谁更匹配，但还不能直接当作信息份额。我们需要非负、总和为 1 的权重，并让高分位置获得更大的份额。Softmax 对每一行分别完成这个转换：

$$
A_{ij}=\frac{\exp(\tilde S_{ij})}{\sum_{\ell=1}^{n}\exp(\tilde S_{i\ell})},
\qquad
\tilde S_{ij}=\frac{q_i\cdot k_j}{\sqrt{d_k}}+M_{ij}.
$$

这里 $d_k$ 是一个 head 中 query 和 key 的维度。点积会累加各维度的贡献；在分量尺度相近的条件下，维度越大，点积的波动通常越大。除以 $\sqrt{d_k}$ 是为了控制得分尺度，避免 softmax 仅因维度增大就过于尖锐，使训练中的梯度变小。

![Softmax 注意力权重示意图](imgs/attention-softmax.png)

- 每一行的权重总和为 1，不同行分别归一化。图中 `it` 这一行就是它分给各个可见位置的注意力份额。
- 分子是 **score 的指数**，分母是**这一行所有 score 的指数之和**，不是直接用 score 除以 score 之和。
- 两个位置的得分差会变成权重的指数比：分差越大，分配越偏向高分位置；分数接近时，分配则较均匀。它不是只选最高分，而是保留一个可微的“软选择”。
- 被 mask 的位置满足 $\exp(-\infty)=0$，因此不参与信息汇总。

这确实与玻尔兹曼权重有相同的数学形式：
$$
p_j=\frac{e^{-\beta E_j}}{\sum_{\ell}e^{-\beta E_\ell}}
\quad\longleftrightarrow\quad
A_{ij}=\frac{e^{\tilde S_{ij}}}{\sum_{\ell}e^{\tilde S_{i\ell}}},
\qquad \tilde S_{ij}\leftrightarrow-\beta E_j.
$$
在统计物理中，$E_j$ 是状态能量，$\beta$ 是逆温度；能量越低，权重越大。在 Attention 中，匹配得分越高，权重越大。这个类比有助于理解分布的集中程度：放大分差类似于降低温度，缩小分差类似于提高温度。但这里的 score 是模型学到的匹配量，不是物理能量。

**5. 用权重汇总 V：让信息真正流动起来**

到目前为止，Q 和 K 只决定了“关注谁、关注多少”。真正传递的信息来自 V：将注意力权重矩阵 $A$ 乘以 $V$，输出的第 $i$ 行就是各个可见位置的 value 按 $A_{ij}$ 加权求和。把前面的步骤合在一起，就得到单个 head 的关键公式：

$$
\operatorname{Attention}(Q,K,V) =\operatorname{softmax}\!\left(\frac{QK^T}{\sqrt{d_k}}+M\right)V.
$$

这里，$n\times n$ 的权重矩阵乘以 $n\times d_v$ 的 value 矩阵，得到 $n\times d_v$ 的输出；$d_v$ 是一个 head 的 value 维度。**每行仍对应原来的 token 位置，但这一行现在汇集了上下文中的信息。**

![根据注意力权重汇总 Value](imgs/attention-values.png)

图中标注的是 GPT-2 的第 4 个 Block、第 3 个 head：`it` 分给 `cat` 的权重为 84%。这表示在该 head 的这次加权汇总中，`cat` 的 value 系数是 0.84，而不是模型以 84% 的概率断定 `it` 就是 `cat`。连线的粗细表示读取权重；最终读到什么，还取决于 V 中的内容。

**6. Multi-head Attention：同一批 token，多套信息读取方式**

一个 head 已经可以同时关注多个 token，为什么还需要多个 head？因为**一个 head 对同一位置只产生一套权重，而当前位置可能需要按不同关系读取信息**。例如，寻找代词指向的对象和读取附近的句法信息，未必适合共用同一套分配比例。Multi-head Attention（MHA）让模型并行学习多套匹配与读取方式。

具体来说，各 head 都读取完整的输入表示 $X$，但使用各自的投影参数 $W_h^Q,W_h^K,W_h^V$，生成自己的 $Q_h,K_h,V_h$。因此，一个 token 在每个 head 中都有一个 query、一个 key 和一个 value。

回到第一张图：在图示的 GPT-2 小模型中，$d_{\rm model}=768$，head 数 $H=12$，每个 head 的 query、key、value 都是 64 维。合并的 $W^Q$ 是 $768\times768$，可以沿输出列拆成 12 个 $768\times64$ 的 $W_h^Q$；对应地，$Q$ 沿列拆成 12 个 $11\times64$ 的 $Q_h$。K 和 V 同理。 各 head 随后独立完成匹配、mask、softmax 和 value 汇总，得到各自的 $11\times11$ 权重表和 $11\times64$ 输出。最后沿特征维度拼接这些输出，再用一个可训练的输出矩阵 $W^O$ 混合它们：

$$
O_h=\operatorname{Attention}(Q_h,K_h,V_h),\qquad
\operatorname{MHA}(X)=\operatorname{Concat}(O_1,\ldots,O_H)W^O.
$$

拼接后的宽度是 $12\times64=768$，输出投影后仍为 768。因此，MHA 提供了多套信息读取方式，同时保持每个 token 的表示宽度不变。这里可以借用 CNN 不同 feature 的直觉：模型有多组可学习的特征提取方式。但我们并不预先指定哪个 head 负责语法、哪个负责指代；这些模式由训练形成，也可能重叠，未必都能归纳为一个清楚的人类概念。

到这里，Attention 完成了当前这一步的任务：**让每个 token 按多套权重读取上下文，再把读到的信息合并为同样宽度的输出。** 它还不是完整的 GPT-2 Block。

**7. MLP：交换信息之后，怎样进一步处理？**
我们仅仅能通过 Attention 机制拿到重组的 token 已有的表征，但我们还需要对 token 进行单独的计算。第二模块 MLP 就像是大家开完会、交换了信息之后每个 token 独立思考自己消化的阶段。第二个模块 **MLP（multilayer perceptron，多层感知机）** 。

MLP 对每个位置分别进行相同的计算：先把向量投影到更宽的特征空间，经过非线性激活函数，再投影回原来的宽度。GPT-2 使用 GELU 激活函数；对一个位置送入 MLP 的行向量 $z$，计算可以写成：

$$
\operatorname{MLP}(z)=\operatorname{GELU}(zW_1+b_1)W_2+b_2.
$$

$W_1,W_2$ 是可训练的投影矩阵，$b_1,b_2$ 是偏置。图示小模型的宽度变化是 **768 → 3072 → 768**：中间层提供更多可学习的特征组合，最后回到 768 维，便于后续模块继续处理。如果去掉中间的非线性，两次线性投影加偏置就可以合并成一次，无法获得这种非线性表达能力。

![GELU 激活函数示意图](imgs/gelu.png)

图中的 GELU 可以理解为一个平滑的筛选函数：较大的正数基本通过，很负的数被压到接近零，零附近则平滑过渡。图中 $\Phi(x)$ 是标准正态分布的累积分布函数，GELU 用它乘以输入 $x$；GPT-2 实现中使用其近似形式。这里不需要展开近似公式，关键是这一步让特征的输出不再只是输入的线性组合。

**“独立计算”不意味着每个 token 有一套独立参数。** 同一个 Block 内，所有位置共享同一个 MLP，只是分别输入各自的向量。Attention 在位置之间传递信息，MLP 在每个位置内部处理特征；MLP 本身不额外读取其他位置，但它处理的表示已经包含 Attention 带来的上下文。

**8. Residual connection：逐层修改，而不是每层重写**

有了 Attention 和 MLP，我们对 $X$ 输入信息进行处理得到了 $F(X)$， 然后不断重复这个过程。如果直接 replace $X$，可想而知我们对初始的信息就会逐渐遗忘，我们又不想遗忘。 随着网络加深，如果每一步都必须将原有表示完整地变换成下一份表示，优化会变得困难：模型既要学习新的处理，又要维持仍然有用的信息。这里的问题不只是“忘记最初的输入”，还包括如何让深层网络中的参数有效地得到训练。

**Residual connection（残差连接）** 提供一条不经过当前计算模块的直接路径：把输入 $x$ 与模块给出的修改量 $F(x)$ 相加，得到 $x+F(x)$。这样，模块可以在已有表示上添加修改，而不必从头重建整份表示；直接路径也为反向传播的梯度提供了通路。这是 ResNet 中的核心思路（[He et al., 2016](https://openaccess.thecvf.com/content_cvpr_2016/papers/He_Deep_Residual_Learning_CVPR_2016_paper.pdf)），GPT-2 将它用于 Attention 和 MLP 两个子模块。

贯穿各层、不断接收这些修改量的表示称为 **residual stream（残差流）**。它不是一份始终不变的原始嵌入：每次相加之后，流中的内容都会更新，这些修改量既来自 Attention 机制，又来自 MLP。残差连接使信息更容易保留和传播，不过不保证信息永远不会被后续计算削弱或抵消。

**9. 把它们组装起来：一个完整的 GPT-2 Block**

还剩图中的 **LayerNorm（Layer Normalization，层归一化）**。残差流不断接收更新，送入计算模块的数值尺度也会变化。LayerNorm 在每个 token 内，沿特征维度进行归一化，再施加可学习的缩放和平移，使后续计算更易于稳定训练，防止某一些值极端偏大。

GPT-2 把 LayerNorm 放在每个子模块之前：先归一化，再计算 Attention 或 MLP，最后把结果加回残差流。这种排列称为 **Pre-LN**。

![GPT-2 Block 的注意力、MLP 与残差连接](imgs/gpt2-block.png)

沿图中从下到上的路径读，一个 Block 可以概括为两次更新。设 $R$ 是进入该 Block 的残差流，$R'$ 是 Attention 更新后的表示，$R_{\rm out}$ 是整个 Block 的输出：

$$
\begin{aligned}
R' &= R+\operatorname{MHA}\!\left(\operatorname{LN}_1(R)\right),\\
R_{\rm out} &= R'+\operatorname{MLP}\!\left(\operatorname{LN}_2(R')\right).
\end{aligned}
$$

这里省略训练时的 dropout；$\operatorname{LN}_1$ 和 $\operatorname{LN}_2$ 是参数各自独立的两个 LayerNorm。图中的主干直接保留当前残差流，旁边的分支读取其归一化版本、计算修改量，再在加号处写回。MLP 读取的是 Attention 已经更新过的表示，因此两次更新是先后进行的。

至此，Block 的分工就清楚了：**Attention 负责从上下文读取信息，MLP 负责在每个位置上进一步处理，残差连接把结果累加到已有表示中，LayerNorm 帮助稳定这些计算。** 输入和输出都是 $n\times d_{\rm model}$ 的矩阵，所以同样的结构可以继续堆叠。

![GPT-2 Block 堆叠示意图](imgs/gpt2-stack.png)

图中的 GPT-2 小模型堆叠了 12 个 Block。这里的“12 层”指 12 个 Block。不同规模的 GPT-2 使用不同的层数和宽度。各 Block 的结构相同，但参数并不共享。后面的 Block 读取前面已经更新过的表示，因此可以在已有的信息整合与特征处理之上继续计算。

从全局看，这就是一条反复进行“读取上下文 → 处理特征 → 更新表示”的流水线。经过全部 Block 后，GPT-2 再做一次最终的 LayerNorm，并将表示映射到词表上的预测分数；这些分数怎样用于生成下一个 token，留到下一节。

#### Predict token

**1. 从最后一个位置的表示，得到下一个 token**

经过全部 Block 和最终的 LayerNorm 后，每个位置都有一份结合了前文的表示。续写时，我们取**最后一个位置**的表示，通过输出层得到词表中每个候选 token 的分数，称为 **logits**。再对这些分数做 softmax，就得到下一个 token 的概率分布：

$$
p(t_{n+1}\mid t_1,\ldots,t_n)=\operatorname{softmax}(h_nW_{\rm out}).
$$

这里 $t_1,\ldots,t_n$ 是已有的 token，$h_n$ 是最后一个位置经过最终归一化后的行向量，$W_{\rm out}$ 将它映射到词表大小的输出空间。这个 softmax 与 Attention 中的 softmax 形式相同，但用途不同：**Attention 在上下文位置之间分配读取权重，这里则在词表中的候选 token 之间分配预测概率。**

接下来可以选取概率最大的 token，也可以按调整后的概率分布采样。选出的 token 被接到文本末尾，成为下一轮预测的输入。模型如此反复生成，直到遇到结束标记或达到长度限制。

**2. 难道要每次重新计算整段文本？**

每进行下一个 token 的预测，一个直接的做法是：每生成一个 token，就把增长后的整段文本重新送入所有 Block。这样可以得到正确的预测，但旧 token 的大量计算会被反复执行。比如说：

- `我很想养一` -> `我很想养一只` -> `我很想养一只猫`

最笨的方法就是在猜出`猫`这个词前的所有句子都经过重复计算，像这里就要经过三次计算。

有没有什么办法能够不这么笨？ 在模型参数、已有文本及其位置不变的正常推理中，追加一个 token 不会改变旧位置在各层的表示，也不会改变由这些表示投影出的 K 和 V。我们可以把它们保留下来，供新位置直接读取，而不必重新计算旧位置经过 Attention 和 MLP 的整个流程。

这就是 **KV cache（Key–Value 缓存）**。它保存的是**每一层 Attention 中，已经处理过的各个位置的 key 和 value**。不同层的表示不同，所以每层都需要自己的缓存；在这里的 MHA 中，各 head 也都有对应的 K 和 V。 为什么不保留 Q？新位置的 query 要与历史位置的 key 匹配，再读取对应的 value；历史 query 则只用于当时那些位置的信息读取，后续位置不会用到它们。因此，标准的逐 token 解码需要持续保留 K、V，而不需要保留历史 Q。

**3. Prefill → Decode：先处理已有文本，再逐步续写**

使用 KV cache 后，生成过程分为两个阶段：

- **Prefill（预填充）**：先处理用户输入的整段 prompt。模型可以并行计算其中各位置的表示，并建立每一层的 KV cache。最后一个位置的输出给出第一个待生成 token 的概率分布。
- **Decode（逐步解码）**：将刚选出的 token 作为新位置送入模型。在每一层，只为这个新位置计算新的 q、k、v；将新的 k、v 追加到该层缓存，然后用新的 q 查询包含自身在内的全部可见 K，按权重汇总 V。这个位置再完成该层的残差更新和 MLP 计算，进入下一层。经过全部层后，它的输出用于选出再下一个 token。

所以，每一轮 decode 都是：**处理刚生成的 token → 在各层追加它的 K、V → 预测再下一个 token。** 一个 token 刚被选出来时，还没有自己的逐层 KV；要等它作为输入经过模型，缓存才会包含它。

![逐 token 解码与 KV cache 示意图](imgs/kv-cache.png)

图中正在处理新位置 `memory`。前面 `Sam` 到 `of` 的 K、V 已经保存在各层缓存中，不再重算；`memory` 仍需经过所有 Block，逐层读取历史缓存并添加自己的 K、V。左侧最终的 768 维表示被映射成 GPT-2 词表中的 50,257 个分数，用来选择 `memory` 后面的 token。右侧按 token 和 layer 排列的缓存说明：**每新增一个位置，就要在每一层保存一份新的 K 和 V。**

从使用体验看，prefill 是长输入影响首个输出等待时间的重要来源；decode 则决定后续 token 怎样逐步出现。

**4. KV cache 节省了什么，又留下什么成本？**

KV cache 用额外的存储换掉历史位置的重复计算。在不压缩或丢弃缓存、使用相同计算精度的情况下，它复用的就是原本会重新算出的 K、V，原则上不改变模型的计算结果；实际实现可能有浮点舍入差异。

但**不重算历史，依然要读取历史**。在这里的全注意力机制中，每个新 query 仍要与所有可见位置的 key 匹配，并汇总对应的 value。固定模型宽度时，这部分每步计算量随上下文长度近似线性增长。KV cache 去掉了旧位置的重复前向计算，却没有把长上下文的读取成本变成常数。

存储成本同样随上下文增长。对于这里各层宽度相同的标准 MHA，单条序列的 KV 数据量可以估算为：

$$
\text{KV cache size (bytes)}\approx 2Lnd_{\rm model}b.
$$

$L$ 是 Block 数，$n$ 是已经缓存的 token 数，$d_{\rm model}$ 是所有 head 合起来的 K 或 V 宽度，$b$ 是每个缓存元素占用的字节数；因子 2 对应 K 和 V。这只计算缓存数据本身，不含额外的内存管理开销。多条请求同时生成时，需要累加它们的缓存；后面介绍的 KV 共享或压缩机制会改变这个估算。

因此，输入越长、回答越长、并发请求越多，通常就需要更多 KV 存储。而且每一步都要读取这些数据，缓存很大时，显存带宽也可能限制生成速度。

本文接下来要介绍的就是各大 LLMs 如何在这些资源中衡量。我们不仅要衡量模型有多少参数，还要衡量每生成一个 token 需要多少计算，以及为了使用上下文，需要保存和读取多少 K、V。

## 02.  Developments of Attention

### 衡量改进：能力与三类资源

GPT-2 的基本框架已经能把上下文转化为下一个 token 的预测。后续发展的目标，是让这套框架学到更多、用好更长的上下文，并以更低的成本生成文本。但这些目标不总是一起实现：增加模型容量可能增加计算，保留更多历史信息也可能增加缓存。

从人类关心的角度看三类资源。

1. Memory for saving the model：模型本身有多大？
2. Compute each token：生成一步要做多少运算，计算量如何？
3. Memory for KV cache/上下文：为后续生成保留多少历史信息？

能力则是这些资源最终服务的目标：模型能否完成任务、利用远处的信息、区分容易混淆的细节？减少计算或缓存的改进，必须继续问它是否损失了这些能力；增加资源的改进，也要问额外投入是否带来了有效提升。

### Attention

回看 GPT-2：它用学到的位置嵌入表示顺序，每层的各个 head 保存自己的 K、V，每个新 query 则读取所有可见位置。这套方案直接而完整，但留下了两组问题：**模型怎样识别和利用更远的上下文？如果要保留这种读取能力，存储与计算能否少一些？**


### How do we represent the position of each new token?
我们思考的第一个问题来自 GPT-2 中 position embedding 的缺陷。
- Position embedding: GPT-2 -> RoPE, NoPE
GPT-2 用有限的绝对位置表表示顺序，原始上下文长度为 1024。要处理更长文本，我们需要更容易延伸的位置表示。

**1. RoPE：用“时钟”表示相对位置**

RoPE 按位置旋转 Q、K 的成对分量，像一组快慢不同的时钟。共同旋转夹角不变，也不改变点积，因此位置对匹配的影响取决于相对距离，而不必逐位置查表（[Su et al., 2023](https://arxiv.org/abs/2104.09864)）。这便于延长上下文，但通常仍需尺度调整和长文本训练。

**2. NoPE：有些层也可以不用“时钟”**

NoPE 不加显式位置编码，仍可从因果掩码和逐层表示中获得顺序线索；它在部分推理和数学任务中展现了更好的长度泛化（[Kazemnejad et al., 2023](https://arxiv.org/abs/2305.19466)）。SmolLM3 将两者混用，每四层有一层去掉 RoPE；其消融实验显示，长上下文表现改善，短上下文能力得以保留（[Bakouch et al., 2025](https://huggingface.co/blog/smollm3)）。


### How do we stop attention from costing more with every token?

#### Calculate
**FlashAttention**
Attention 的成本不只来自运算，也来自数据搬运。以训练或 prefill 为例，直接实现会把完整的 $n\times n$ 得分表和权重表存入 GPU 显存（HBM），再读出来继续计算；序列越长，这些中间结果越大。
FlashAttention 把 Q、K、V 分块放进容量小但更快的片上存储（SRAM），边计算得分，边累积 softmax 的归一化量和加权后的 V，最终得到输出，不必保存完整的中间表。图中的“最后再除”概括了这个思路；实际还会动态缩放累积量，保证数值稳定（[Dao et al., 2022](https://arxiv.org/abs/2205.14135)）。

![FlashAttention 分块计算示意图](imgs/flash-attention.png)

**数学结果不变，中间存储和搬运减少，因此可以更快、更省显存。** 原论文在 GPT-2 等模型的训练中验证了加速，但收益并非固定倍数。它仍计算所有允许的注意力连接，也不缩小 KV cache；逐 token 生成时，读取历史的成本依然随上下文增长。后续机制除了减少理论计算或存储，也需要考虑能否高效实现。

#### **Each token stays in the KV cache：每个 token 能否存得更少？**
**1. MHA → MQA → GQA：多个 query，是否需要独立的 KV？**
比如一件商品，四个人分别关心尺寸、颜色、皮质和设计，却可以共用同一个商品页面。Attention 也可以保留不同的查询方式，同时共享被查询的信息：
- **MHA（Multi-Head Attention）**：每个 query head 对应自己的一组 K、V，表达灵活，但缓存较大。
- **MQA（Multi-Query Attention）**：所有 query head 共享一组 K、V。它仍然有多个 query，不是单头注意力；缓存显著缩小，但共享同一套信息表示可能损失模型能力（[Shazeer, 2019](https://arxiv.org/abs/1911.02150)）。
- **GQA（Grouped-Query Attention）**：折中方案。把 query head 分组，组内共享一组 K、V，组间保留不同的 K、V。它在缓存大小和表达能力之间折中，分的是 head，不是 token（[Ainslie et al., 2023](https://arxiv.org/abs/2305.13245)）。

![MHA、GQA 与 MQA 的 KV head 对比](imgs/mha-gqa-mqa.png)

图中三种方案都有 32 个 query head，但分别使用 32、8、1 个 KV head；GQA 中每 4 个 query head 共用一组 KV。在相同 head 维度下，KV 缓存量也按这个比例变化。SmolLM3 就采用了 GQA，其实验显示可以缩小缓存，同时保持与 MHA 相当的表现（[Bakouch et al., 2025](https://huggingface.co/blog/smollm3)）。

**2. MLA：保留不同 head 的读取方式，把历史存成“速记”**
DeepSeek-V2 使用 **MLA（Multi-head Latent Attention）**：每个 token 先生成一个低维潜在向量，各 head 的 K、V 由它通过不同投影得到。缓存主要保存这个共享的“速记”，而不是展开后的全部 K、V，有点像我们保存的是一个个 zip，现在打分也是针对压缩包打分；`kv_lora_rank` 控制的就是这个潜在向量的维度（[DeepSeek-AI, 2024](https://arxiv.org/abs/2405.04434)）。 每次查询都要逐项解压？**不必。** 利用矩阵乘法的结合律，可以把 K 的升维矩阵合并到 query 的变换中，直接给“速记”打分；V 也可以先在潜在空间加权汇总，再将升维与输出投影合并。 

不过，直接给完整的 Q、K 加 RoPE，会在这些矩阵之间插入随位置变化的旋转，阻碍上述合并。因此 MLA 使用**解耦 RoPE**：内容部分继续走压缩路径，另设较小的位置分量承担旋转，并额外缓存相应的位置 key。

MLA 的直接收益是缩小 KV cache，但有可能牺牲 token 的计算量。它与 MQA、GQA 一样，减少了每个 token 的存储，却仍然按 token 保留完整的历史。


#### For each token, query 是否一定要读完整的历史（句子）？
**1. Sliding Window：从全历史连接，改成局部连接**
许多预测依赖附近文本，因此可以让每个 query 只读取包含自身在内的最近 $w$ 个位置。原本覆盖整个下三角的注意力权重表，就变成沿对角线分布的带状矩阵，类似有限程相互作用的哈密顿量矩阵（想象最近邻 Hubbard model，最近邻 hopping term 和 on-site 势能）。

当然，少了全连接的机制，我们不得不想一个问题：局部读取是否还能有效传递更远的信息？答案是堆叠。 **信息还是可以逐层传递**：当前层读取附近 token，而它们在前一层已经读取了更早的内容。Mistral 7B v0.1 就采用这种 Sliding Window Attention，并用滚动缓存丢弃窗口外的 KV，使局部层的缓存和每步注意力计算受窗口大小约束（[Jiang et al., 2023](https://arxiv.org/abs/2310.06825)）。

代价是远处信息只能间接传来，细节可能丢失。常见折中是**多数层读取附近，间隔插入全局层 global layer**，保留直接访问远处内容的机会。 

**2. Attention sink：注意力凹陷**
但上述还可能会遇到一个问题：将已有模型的历史 KV 直接截成窗口，一些开头 token 即使没有重要语义，也长期获得很高的注意力权重。这就是 **attention sink（注意力汇聚点）**

一个解释来自 softmax：每行权重必须加起来等于 1，即使某个 head 此刻不需要读取多少信息，也得分配这些权重。始终可见的开头位置容易被学成承接多余权重的地方；窗口滑动时删掉它们，就可能突然改变模型习惯的注意力分布。 StreamingLLM 因而保留**少量开头 token 的 KV + 最近窗口**，在其流式语言建模实验中恢复了稳定表现。研究还发现，把开头几个 token 换成换行符仍能起作用，说明关键不只是这些词的含义（[Xiao et al., 2024](https://arxiv.org/abs/2309.17453)）。

**3. Gated Attention：不需要的信息，可以少写入**
另一种思路是在 Attention 输出后加一个由当前输入决定的 sigmoid 门，像调光器一样控制读到的信息有多少进入后续计算。模型由此可以压低不需要的输出，而不必只靠把权重倾倒给某个 token。相关训练实验观察到 attention sink 减弱或消失，并改善了长度泛化（[Qiu et al., 2025](https://arxiv.org/abs/2505.06708)）。

这种对于读取 token 的取舍方案，前面我们说了，可能造成遗忘，模型的性能可能会下降并且较难发现。比如一些实验室在微调智能体中发现，还是需要提供全注意力机制才有可能回到原来的性能。 

#### **Memory 机制：用固定大小的状态代替逐项历史**
如果希望持续利用长历史，又不想承担 global layer 逐项读取的成本，可以换一种记忆方式：**不为每个 token 单独保存 KV，而是把信息累积到固定大小的 state 中。** Linear Attention（线性注意力）提供了这种路线。

**1. 为什么先算 $K^TV$，就不需要越来越大的匹配表？**
先暂时拿掉 softmax 和因果 mask，只看矩阵乘法。设 $Q,K$ 的形状为 $N\times d_k$，$V$ 为 $N\times d_v$，则：

$$
\underbrace{(QK^T)}_{N\times N}V =Q\underbrace{(K^TV)}_{d_k\times d_v}.
$$

左边先建立 token 之间的匹配表，大小随 $N^2$ 增长；右边先沿 token 维度汇总，得到固定大小的 $d_k\times d_v$ 矩阵，我们把 $K^TV$ 先乘的矩阵叫做 state。**后乘 Q 确实得到 $N$ 行输出，但不会重新产生 $N\times N$ 的中间表。** 逐 token 生成时，新的 query 只有一行，输出也只有一行。

普通 softmax 隔在 QK 与 V 之间，不能直接这样交换顺序。因此，线性注意力不用 softmax，改用可分解的匹配形式，常配合特征映射和归一化（[Katharopoulos et al., 2020](https://proceedings.mlr.press/v119/katharopoulos20a.html)）。

**2. 因果生成时，state 怎样更新？**
为避免读取未来信息，每一步只汇总截至当前位置的 K、V。省略特征映射和归一化，最简单的更新是：
$$
S_t=S_{t-1}+k_t^Tv_t,\qquad o_t=q_tS_t.
$$

这里 $q_t,k_t,v_t$ 都是当前 token 的行向量，$S_0=0$。每来一个 token，就往 $S$ 写入一份信息；历史变长，$S$ 的尺寸不变。固定模型宽度时，处理整段 $N$ 个 token 的计算随 $N$ 线性增长，这就是叫线性注意力机制的来源，而标准全注意力的匹配与汇总是 $N^2$ 量级。

根本的取舍是：**历史不断增长，记忆容量却不增长，而且写入时还不知道未来会问什么。** 多条 KV 被叠进同一个 state，相近 key 对应的信息可能互相干扰；未来 query 只能读取这份混合记忆，不能再回头逐项查找。问题因此不只是少了 softmax，而是有限记忆怎样保留仍然有用的信息、清除过时内容，并避免新旧记录混在一起。

后续改进针对的正是这个写入问题：
- **Gated**：控制旧状态保留多少、遗忘多少，避免过时信息一直累积；它调节记忆更新，与前面调节 Attention 输出的门控不同。
- **Delta**：先读取当前 key 对应的旧 value，再按新旧差值纠正记忆，而不是把新记录直接叠上去。
- **Gated DeltaNet**：结合遗忘控制与定向纠错，改善有限状态的使用，但并未把它变成可逐项访问的完整历史（[Yang et al., 2025](https://arxiv.org/abs/2412.06464)）。

**Sparse Attention：等问题来了，再决定读哪段历史**
上述线性注意力机制虽然极大减缓了上下文增长所需要的缓存，但它也有问题。 未来的 query 可能问到任意一处细节，提前把历史合成固定状态，就可能丢掉届时才显得重要的信息。因此，动态稀疏注意力走另一条路线：**保留可检索的历史条目，把取舍推迟到读取时，再根据当前 query 选择相关位置。** 它希望降低查询成本，同时保留找回远处细节的机会。

这像英文跳读：先扫一遍找重点，再精读相关内容；也像在因果 mask 之外，加上由当前 query 决定的第二个 mask。若每次选取固定数量的 token 或 block，固定的是**本次读取预算**，注意不是总 KV cache；为保留检索机会，历史缓存通常仍会增长。

筛选可以逐 token 轻量打分，也可以先给一堆 token 的打包 zip 打分，再读取 zip 中的细节。还可以用压缩表示做粗筛：压缩越强，表示通常越省，但细节越少；因此可以结合粗粒度概览与细粒度读取。DeepSeek 提出的 **NSA** 就组合了压缩概览、精选块和局部窗口（[Yuan et al., 2025](https://arxiv.org/abs/2502.11089)）。

这条路线减少了完整 Attention 的读取量，但筛选可能漏掉关键信息，筛选本身也有成本。**少读不等于少存**：只要仍需随时检索历史，缓存通常就继续增长。它与线性注意力的区别是：一个保留历史、选择性读取；另一个把历史合并成固定大小的记忆。

---

回顾 GP2-2 的基本模块，后续 Attention 机制的发展始终围绕两件事：在尽可能满足长上下文的基础上，**让当前 token 找到有用的历史信息，同时控制保存和读取历史的成本。** RoPE、NoPE 改变位置信息参与匹配的方式；FlashAttention 保持计算目标，减少中间存储与搬运；MQA、GQA、MLA 则缩小每个历史 token 的 KV 表示。 Sliding Window 按距离限制读取；线性注意力在写入时把历史合并，动态稀疏注意力保留历史条目，在查询时选择读取。 


----
## Developments of MLP

MLP 则在每个 token 上进一步处理这些特征。扩大 MLP 可以增加模型容量，但普通稠密 MLP 每个 token 都要完整计算。这里的核心问题是：**能否让模型拥有更多参数，却不让每个 token 的计算量同比增长？**

**1. Gated MLP：先提高特征处理的表达能力**
GPT-2 的 MLP 是“升维 → GELU → 降维”。Gated MLP 则分出两条投影分支：一条产生内容，一条经过激活后调节内容，两者逐元素相乘，再投影回原宽度。SwiGLU 就属于这一类，DeepSeek-V3 的专家 MLP 也使用它。它让特征之间有更灵活的乘法交互。（[Shazeer, 2020](https://arxiv.org/abs/2002.05202)；[DeepSeek-AI, 2024](https://arxiv.org/abs/2412.19437)）。

**2. MoE**
MoE（Mixture of Experts，混合专家）把一套 MLP 换成多套专家 MLP，由路由器根据当前 token 的表示选择少数专家，再加权合并输出。分工由训练形成，不同 token 可以走不同的专家组合。这样，增加专家数量就能扩大总容量，而每次只计算其中少数，**总参数量与激活参数量便不再绑定增长**。 例如 DeepSeek-V3 主模型有 6710 亿总参数，每个 token 激活约 370 亿（[DeepSeek-AI, 2024](https://arxiv.org/abs/2412.19437)）。

**3. Auxiliary loss → bias：怎样避免所有 token 挤向少数专家？**
训练时发现，由 token 自己训练出来的专家选择倾向有可能总是选那几个专家。 路由器若持续偏向少数专家，其他专家就缺少训练机会，模型的总容量也难以充分利用。常见做法是加入 **负载均衡辅助损失（auxiliary loss）**，鼓励更均匀的分配；但约束过强，又会干扰“为当前 token 选合适专家”的目标。

DeepSeek-V3 改为给专家的路由分数加入动态 **bias**：过忙的专家降低偏置，过闲的提高偏置，让均衡调节不必主要依赖额外损失的梯度。偏置用于决定选谁，输出的混合权重仍由原始匹配分数得到。它因此被称为 auxiliary-loss-free balancing，不过模型仍保留很小的序列级辅助损失，防止单条序列极端失衡（[DeepSeek-AI, 2024](https://arxiv.org/abs/2412.19437)）。

## 其它组件

Attention 和 MLP 之外，还可以改进信息怎样跨层传递、已有模式怎样读取，以及输出怎样生成。这些是不同的改进方向。


#### 残差流：信息怎样跨层传递？
**mHC：增加传递路径，同时约束混合方式。** 标准残差连接沿一条主干累加更新。Hyper-Connections 将它扩成多条残差流，让层之间有更丰富的信息交换；但自由混合也可能使信号在深层传播中失稳。DeepSeek 提出的 mHC 对流之间的混合权重施加非负、行列和为 1 的约束，在保留交换能力的同时稳定传播。实验显示它有助于扩展深层模型，但多条残差流仍带来额外的存储与处理成本（[Xie et al., 2026](https://arxiv.org/abs/2512.24880)）。

**Attention Residuals：当前层该读取哪些早期层的结果？** 普通残差把各层输出以固定权重不断相加，早期信息混在一起，后面的层难以选择性读取。Kimi 团队用注意力权重聚合此前各层的表示，让每层按内容选择信息来源；这里关注的是**同一 token 在深度方向的不同表示**。保存所有层输出有成本，因此 Block AttnRes 将层分组，在组级表示上做选择。研究在 Kimi Linear 架构的训练实验中验证了收益（[Kimi Team, 2026](https://arxiv.org/abs/2603.15031)）。

#### Engram：熟悉的模式，能否直接查出来？
模型遇到反复出现的词组、实体名称等局部模式时，仍可能需要多层计算重建相关特征。DeepSeek 的 **Engram** 给模型增加一条查表路径：用附近的 token 组合（N-gram）确定地址，取出学习到的向量，再由当前上下文控制如何融合进表示（[Cheng et al., 2026](https://arxiv.org/abs/2601.07372)）。

它把“存储熟悉模式”和“动态处理信息”部分分开，与 MoE 的按需计算互补。

#### 输出：是否必须每轮只前进一步？
**Multi-token Prediction（MTP）：训练时多预测几步，推理时可以用来打草稿。** 普通训练只要求当前位置预测下一个 token，MTP 增加对后续多个 token 的预测目标，让表示学习到更远的后续关系（[Gloeckle et al., 2024](https://arxiv.org/abs/2404.19737)）。DeepSeek-V3 使用 MTP 改善训练；推理时也可以利用这些预测生成候选片段，再由主模型验证，接受的部分一起推进（[DeepSeek-AI, 2024](https://arxiv.org/abs/2412.19437)）。

**Diffusion：它更像是先生成一个画布，预测的 token 会逐渐在画布上变得清晰。** 以 LLaDA 为例，模型从被 mask 的输出序列开始，反复预测、保留或重新遮住部分位置，逐步形成完整文本。一轮可以同时处理多个位置，但通常需要多轮去噪，并非一次就生成全部结果。也可以按 block 生成：块内扩散，块间仍从左到右推进（[Nie et al., 2025](https://arxiv.org/abs/2502.09992)）。它改变了生成方式，但多轮计算也有成本，速度与质量需要共同衡量。

把这些路线放在一起看：MoE 让容量按需调用，Engram 让部分模式直接查表，残差改进让跨层信息更好地被利用，MTP 与 diffusion 则改变生成的推进方式。它们共同追求的是：**把有限的计算用在当前真正需要的处理上。**


## 总结

从 GPT-2 出发，模型把文本变成向量，用 Attention 读取上下文，用 MLP 处理特征，通过残差流逐层更新，最终预测后续 token。理解这条基本流程，就能看清后续技术究竟改了哪里。

这些改进共同面对三个预算：**模型参数的存储、每个 token 的计算、上下文的缓存。** 不同路线重新安排信息怎样保存、选择、处理和生成，争取以有限资源获得更强能力。无论后续 LLMs 如何发展，判断一项新技术，我们始终更关注的是：**它解决了哪个瓶颈，省下了什么，又保留或牺牲了哪些能力？**

## 术语速记

- LLM: Large Language Model
- embedding 嵌入
- query 查询，like 询问
- key, like label
- value is just value, 如果被选中，这就是它能给的值
- causal mask 因果掩码，这里其实就有点像我们之前读到的，CNN 等网络通过 Mask 实现自回归
- Scaled Dot-Product Attention
- Rotary Position Embedding, RoPE
- Post-training, 后训练，将基础模型微调为助手的阶段
- HBM，高带宽内存
- playful reciprocity 调皮式的借用回应
- SRAM 芯片旁边比较小而速度极快的内存
- IO aware, IO 感知
- split by tile 
- shaky training 训练不稳定
- quality degradation
- Attention sink 注意力凹陷，即某个头会将不需要的注意力倾倒于某个 token 的地方
- garbled 失真
- perplexity
- Lightning Indexer 闪电索引器，小型评分器，先评分再为第二个 mask 提供便利
- dimmer
- routing collapse 路由坍塌，一些 GPU 闲置但是被占用所以也落不着好
- auxiliary-loss-free balancing 无辅助损失平衡 (deepseek v3)
