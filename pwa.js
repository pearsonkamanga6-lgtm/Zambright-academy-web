(function(){
  'use strict';

  var installButton = document.getElementById('zb-install-app');
  var deferredPrompt = null;
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

  function showInstallButton(show){
    if(!installButton) return;
    installButton.hidden = !show;
    installButton.setAttribute('aria-hidden', String(!show));
  }

  if(standalone) showInstallButton(false);

  window.addEventListener('beforeinstallprompt', function(event){
    event.preventDefault();
    deferredPrompt = event;
    if(!standalone) showInstallButton(true);
  });

  if(installButton){
    installButton.addEventListener('click', function(){
      if(!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function(choice){
        if(choice && choice.outcome === 'accepted') showInstallButton(false);
        deferredPrompt = null;
      }).catch(function(){
        deferredPrompt = null;
      });
    });
  }

  window.addEventListener('appinstalled', function(){
    deferredPrompt = null;
    showInstallButton(false);
  });

  if('serviceWorker' in navigator){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('./service-worker.js', {scope:'./'}).catch(function(){
        // The website remains fully usable if offline support is unavailable.
      });
    });
  }
})();
