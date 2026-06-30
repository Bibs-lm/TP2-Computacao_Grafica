# 🎨 Computação Gráfica — Algoritmos e Curvas

> Trabalho prático da disciplina de **Computação Gráfica** — PUC Minas  
> Gabriela Lacerda Muniz · 2026

---

## 🌐 Demonstração Online

<p align="center">
  <a href="[https://bibs-lm.github.io/Computacao-Grafica/](https://bibs-lm.github.io/Tp2-Computacao_Grafica/)" target="_blank">
    <img src="https://img.shields.io/badge/Acessar%20Projeto-Online-5fb6aa?style=for-the-badge">
  </a>
  &nbsp;
  <a href="docs/documentacao.pdf" target="_blank">
    <img src="https://img.shields.io/badge/Documentação%20Completa-PDF-6a1b9a?style=for-the-badge">
  </a>
</p>

---

## 📚 Sobre o Projeto

Uma aplicação interativa de Computação Gráfica que implementa algoritmos fundamentais da área com visualização em uma **matriz de pixels**, permitindo interação direta via mouse. O projeto abrange rasterização de primitivas, transformações geométricas 2D, recorte de retas e curvas paramétricas cúbicas.

---

## 🧱 Funcionalidades

### ✏️ Rasterização de Primitivas

| Ferramenta | Algoritmo | Descrição |
|---|---|---|
| DDA | Digital Differential Analyzer | Incrementos fracionários, aritmética float |
| Bresenham (Reta) | Bresenham | Apenas aritmética inteira, alta eficiência |
| Circunferência | Bresenham | Simetria de 8 octantes |
| Elipse | Ponto Médio | Dois raios, duas regiões de gradiente |

### 🔄 Transformações Geométricas 2D

- **Translação** — deslocamento em Δx e Δy
- **Rotação** — em torno do centróide do objeto
- **Escala** — fator Sx e Sy independentes
- **Reflexão** — em relação ao eixo X, eixo Y ou à origem (XY)

> Todas as transformações funcionam tanto em primitivas quanto nos pontos de controle das curvas.

### ✂️ Recorte de Retas

- **Cohen-Sutherland** — regiões codificadas (outcode)
- **Liang-Barsky** — equação paramétrica

### 〜 Curvas Paramétricas Cúbicas

- **Hermite Cúbica** — definida por 2 pontos e 2 vetores tangente; controle intuitivo via alças
- **Interpolada Cúbica** — a curva *passa* pelos 4 pontos de controle usando a matriz M_I

---

## 🖱 Interação

- Interface baseada em cliques no canvas
- Preview em tempo real durante a definição de curvas
- Guias visuais com numeração dos pontos de controle
- Undo/Redo (Ctrl+Z / Ctrl+Y)
- Seleção e transformação de objetos individuais
- ESC cancela operações em andamento

---

## 📄 Documentação

A documentação técnica completa está disponível em:  
**[`docs/documentacao.pdf`](docs/documentacao.pdf)**

Ela inclui: fundamentos matemáticos dos algoritmos, derivação das matrizes M_H e M_I, comparativo das curvas e manual de uso.

---

## 📌 Observações

- Projeto acadêmico individual — PUC Minas, disciplina de Computação Gráfica
- Implementado puramente em HTML5 Canvas + JavaScript vanilla, sem dependências externas
