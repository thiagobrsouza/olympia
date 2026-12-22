# Prompt para gerar as telas (Google Stitch, v0, Figma Make)

**Opcional.** O agente já consegue construir as telas a partir de `.ohana/specs/03-design.md`. Use este prompt só se quiser ver e ajustar as telas antes.

Abra https://stitch.withgoogle.com (ou https://v0.dev) e cole o texto abaixo. Gere uma tela por vez se a ferramenta preferir.
Depois exporte as imagens para `docs/design/` do projeto e liste os caminhos na etapa 3 do ohana (ou em `.ohana/specs/03-design.md`).

---

Crie o design de interface para **Olympia**: Sistema web e mobile para controle de gasto calórico, alimentação e treino

**Público:** Pessoas que queiram controlar calorias e treino
**Dispositivos:** Celular primeiro (mobile first)
**Estilo:** Amigável / acolhedor; marca acolhedora
**Tema:** Claro
**Modelo de estilo:** Acolhedor (detalhes e tokens em .ohana/specs/03-design.md, seção Design system)
**Cores:** cor primária #e16614, cor secundária #e48807
**Tipografia:** Inter para textos, popping para títulos
**Idioma dos textos:** português do Brasil, tom informal e próximo
**Acessibilidade:** WCAG 2.2 nível AA (recomendado): contraste adequado, foco visível, textos legíveis.

**Telas:**
1. Login: e-mail ou possibilidade de usar google/facebook
2. Minhas informações: informações do usuário, dados, históricos
3. Tela inicial: gráfico mostrando os macronutrientes até o momento por dia, consumo de água, adição de comida. Inclusão de exercícios
4. Alimentos: divididos por tipos, inclusive os particulares cadastrados pelo usuário
5. Exercícios: opcional para o usuário poder gerenciar seus exercícios, cargas etc

**Funcionalidades que as telas precisam permitir:**
- Alimentos previamente cadastrados para facilitar (consultar base oficial de alimentos). São eles:
- frutas gerais
- tubérculos gerais: batata, mandioca, milho, grão de bico etc
- carboidratos principais preparados para consumo: arroz, feijão, pão francês, aveia
- proteinas gerais: carnes vermelhas preparadas, frango cortes preparados, carnes suínas preparadas, ovos, leite
- usuário pode cadastrar alimentos pessoais para um controle interno
- a cada 30 dias, o usuário repassa as informações para acompanhar evolução ou declínio

Use dados de exemplo realistas em português. Mantenha consistência de componentes entre as telas.
