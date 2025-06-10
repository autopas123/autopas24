let swiper = new Swiper(".swiper", {
    effect: "cube",
    allowTouchMove:false,
    grabCursor: false,
    cubeEffect: {
        shadow: true,
        slideShadows: true,
        shadowOffset: 20,
        shadowScale: 0.94,
    },
    mousewheel:true
});
swiper.sliderMove = function (s, e) {
    console.log(s)
}

function Navigate(indx) {
    for (let i of document.querySelectorAll(".Links li")) i.classList.remove("activeLink")
    Array.from(document.querySelectorAll(".Links li"))[indx].classList.add("activeLink")
    swiper.slideTo(indx, 1000, true)
}

function repeatAnimation() {
    let button = document.querySelector(".buttonGroup");
    setTimeout(() => {
        button.classList.add("animate-btn");
        setTimeout(repeatAnimation, 1000);
    }, 5000);
    button.classList.remove("animate-btn");
}
repeatAnimation();














    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate__animated', 'animate__fadeInUp');
                observer.unobserve(entry.target); // Optional: Animate only once
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.swiper-slide h1, .swiper-slide h2, .swiper-slide p, .swiper-slide img, .swiper-slide .service, .swiper-slide .project').forEach(el => {
        observer.observe(el);
    });




















