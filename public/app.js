const API = 'http://localhost:3000';

async function uploadFile() {
    const fileInput = document.getElementById('fileInput');
    const file = fileInput.files[0];
    const status = document.getElementById('status');

    if (!file) return alert('Selecciona un archivo');

    status.textContent = 'Obteniendo permiso de subida...';

    // 1. Pedir la Presigned URL al Backend
    const res = await fetch(`${API}/api/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            filename: file.name,
            contentType: file.type,
            sizeBytes: file.size
        })
    });

    const { uploadUrl, error } = await res.json();
    if (error) return alert('Error: ' + error);

    // 2. Subir directamente a S3 usando PUT
    status.textContent = 'Subiendo imagen directamente a S3...';
    const uploadRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file
    });

    if (uploadRes.ok) {
        status.textContent = '¡Subida exitosa!';
        loadGallery();
    } else {
        status.textContent = 'Error al subir a S3.';
    }
}

async function loadGallery() {
    const res = await fetch(`${API}/api/images`);
    const items = await res.json();
    const gallery = document.getElementById('gallery');
    
    gallery.innerHTML = items.map(i => `
        <div class="card">
            <img src="${i.url}">
            <p><button onclick="deleteImage('${i.key}')">Eliminar</button></p>
        </div>
    `).join('');
}

async function deleteImage(key) {
    if (!confirm('¿Seguro?')) return;
    await fetch(`${API}/api/images?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
    
    loadGallery();
}

// Cargar galería al iniciar
loadGallery();