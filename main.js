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
swiper.on('slideChange', function () {
    console.log('Slide changed to: ' + this.activeIndex);
});

function Navigate(indx) {
    for (let i of document.querySelectorAll(".Links li")) i.classList.remove("activeLink")
    Array.from(document.querySelectorAll(".Links li"))[indx].classList.add("activeLink")
    swiper.slideTo(indx, 1000, true)
}

function repeatAnimation() {
    let button = document.querySelector(".buttonGroup");
    button.classList.add("animate-btn");
    setTimeout(() => {
        button.classList.remove("animate-btn");
        setTimeout(repeatAnimation, 5000);
    }, 800);
}
repeatAnimation();
