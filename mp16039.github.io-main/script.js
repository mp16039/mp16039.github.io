// Project filters
const chips = document.querySelectorAll('.chip');
const projects = document.querySelectorAll('#projects .project');

function applyFilter(tag) {
    chips.forEach(c => c.classList.toggle('active', c.dataset.filter === tag));
    projects.forEach(p => {
        const show = tag === 'all' || p.dataset.tags.split(' ').includes(tag);
        p.classList.toggle('hidden', !show);
    });
}

chips.forEach(c => c.addEventListener('click', () => applyFilter(c.dataset.filter)));

document.querySelectorAll('.interest').forEach(b => {
    b.addEventListener('click', () => {
        applyFilter(b.dataset.filter);
        document.getElementById('projects').scrollIntoView({ behavior: 'smooth' });
    });
});

// Thumbnail galleries
document.querySelectorAll('.gallery').forEach(g => {
    const main = g.querySelector('.main');
    g.querySelectorAll('.thumbs img').forEach(t => {
        t.addEventListener('click', () => {
            main.src = t.src;
            main.alt = t.alt;
            g.querySelectorAll('.thumbs img').forEach(x => x.classList.remove('selected'));
            t.classList.add('selected');
        });
    });
});

// Lightbox
const box = document.querySelector('.lightbox');
const boxImg = box.querySelector('img');

document.querySelectorAll('.gallery .main').forEach(img => {
    img.addEventListener('click', () => {
        boxImg.src = img.src;
        boxImg.alt = img.alt;
        box.hidden = false;
    });
});

box.addEventListener('click', e => {
    if (e.target !== boxImg) box.hidden = true;
});

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') box.hidden = true;
});
