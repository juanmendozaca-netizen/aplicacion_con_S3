require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { S3Client, PutObjectCommand, GetObjectCommand, 
        DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Para servir el frontend

const s3 = new S3Client({ 
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

const BUCKET = process.env.S3_BUCKET;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_MB = 5;

// 1) Generar presigned URL para subir
app.post('/api/upload-url', async (req, res) => {
  try {
    const { filename, contentType, sizeBytes } = req.body;

    if (!ALLOWED_TYPES.includes(contentType)) {
      return res.status(400).json({ error: 'Tipo de archivo no permitido' });
    }
    if (sizeBytes > MAX_SIZE_MB * 1024 * 1024) {
      return res.status(400).json({ error: 'Archivo demasiado grande' });
    }

    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `originales/${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeName}`;

    const cmd = new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: contentType
    });

    const url = await getSignedUrl(s3, cmd, { expiresIn: 300 });
    res.json({ uploadUrl: url, key });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2) Listar imagenes
app.get('/api/images', async (req, res) => {
  try {
    const list = await s3.send(new ListObjectsV2Command({
      Bucket: BUCKET, Prefix: 'originales/'
    }));

    const items = await Promise.all((list.Contents || [])
      .filter(obj => !obj.Key.endsWith('/')) // Ignorar carpetas
      .map(async obj => {
        const url = await getSignedUrl(s3,
          new GetObjectCommand({ Bucket: BUCKET, Key: obj.Key }),
          { expiresIn: 900 }
        );
        return { key: obj.Key, size: obj.Size, url };
      }));

    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3) Eliminar imagen
// Usamos un Query Parameter en lugar de un Path Parameter
app.delete('/api/images', async (req, res) => {
  try {
    const key = req.query.key; // Se enviaría como /api/images?key=foto.jpg
    
    await s3.send(new DeleteObjectCommand({
      Bucket: BUCKET, 
      Key: key
    }));
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT, () =>
  console.log(`API escuchando en http://localhost:${process.env.PORT}`));