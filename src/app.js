import express from 'express';
import path from 'path';
import { aguardarProbeSupabase } from './data/supabaseClient.js';
import clientesRoutes from './routes/clientesRoutes.js';
import livrosRoutes from './routes/livrosRoutes.js';
import pedidosRoutes from './routes/pedidosRoutes.js';
import cuponsRoutes from './routes/cuponsRoutes.js';
import trocasRoutes from './routes/trocasRoutes.js';
import analiseRoutes from './routes/analiseRoutes.js';
import checkoutRoutes from './routes/checkoutRoutes.js';
import logsRoutes from './routes/logsRoutes.js';
import notificacoesRoutes from './routes/notificacoesRoutes.js';
import chatbotRoutes from './routes/chatbotRoutes.js';

const app = express();

app.use(express.json());

// Garante que a verificacao inicial de conectividade com o Supabase finalize antes da primeira requisicao API
app.use('/api', async (_req, _res, next) => {
  await aguardarProbeSupabase();
  next();
});

// Rotas da API REST
app.use('/api/clientes', clientesRoutes);
app.use('/clientes', clientesRoutes);
app.use('/api/livros', livrosRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/cupons', cuponsRoutes);
app.use('/api/trocas', trocasRoutes);
app.use('/api/analise', analiseRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/notificacoes', notificacoesRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/ia', chatbotRoutes);

// Mapeamento absoluto do diretório estático público
const publicPath = path.resolve('public');
app.use(express.static(publicPath));

// Redirecionamento da raiz para a área administrativa de clientes
app.get('/', (req, res) => {
  res.redirect('/admin/clientes.html');
});

export default app;
